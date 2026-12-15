package iuh.fit.ai_service.service;

import iuh.fit.ai_service.client.LearningCatalogClient;
import iuh.fit.ai_service.dto.ClassRequirementAnalysisDtos.ClassExtractedRequirement;
import iuh.fit.ai_service.dto.ClassRequirementGroundingDtos.GroundClassRequirementRequest;
import iuh.fit.ai_service.dto.ClassRequirementGroundingDtos.GroundClassRequirementResponse;
import iuh.fit.ai_service.dto.ClassRequirementGroundingDtos.GroundedClassRequirement;
import iuh.fit.ai_service.dto.RequirementAnalysisDtos.PreferredSchedule;
import iuh.fit.ai_service.dto.RequirementGroundingDtos.CatalogContext;
import iuh.fit.ai_service.dto.RequirementGroundingDtos.CatalogItem;
import iuh.fit.ai_service.dto.RequirementGroundingDtos.CatalogReference;
import iuh.fit.ai_service.dto.RequirementGroundingDtos.Clarification;
import iuh.fit.ai_service.dto.RequirementGroundingDtos.ClarificationField;
import iuh.fit.ai_service.dto.RequirementGroundingDtos.ClarificationOption;
import iuh.fit.ai_service.dto.RequirementGroundingDtos.ClarificationReason;
import iuh.fit.ai_service.dto.RequirementGroundingDtos.GroundedLocation;
import iuh.fit.ai_service.dto.RequirementGroundingDtos.GroundingStatus;
import iuh.fit.ai_service.dto.RequirementGroundingDtos.LearningCatalogSnapshot;
import iuh.fit.ai_service.dto.RequirementGroundingDtos.LearningCategory;
import iuh.fit.ai_service.dto.RequirementGroundingDtos.LearningLevel;
import iuh.fit.ai_service.dto.RequirementGroundingDtos.LearningOption;
import iuh.fit.ai_service.dto.RequirementGroundingDtos.LearningSubject;
import iuh.fit.ai_service.dto.TutorMatchingDtos.TeachingMode;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

@Service
public class ClassRequirementGroundingService {
    private static final Pattern DIACRITICS = Pattern.compile("\\p{M}+");
    private static final Pattern NON_ALNUM = Pattern.compile("[^\\p{IsAlphabetic}\\p{IsDigit}]+");

    private final LearningCatalogClient catalogClient;
    private final CatalogGroundingService locationGroundingService;

    public ClassRequirementGroundingService(LearningCatalogClient catalogClient,
                                           CatalogGroundingService locationGroundingService) {
        this.catalogClient = catalogClient;
        this.locationGroundingService = locationGroundingService;
    }

    public GroundClassRequirementResponse ground(GroundClassRequirementRequest request) {
        ClassExtractedRequirement input = request.requirement();
        LearningCatalogSnapshot snapshot = catalogClient.groundingSnapshot();
        if (snapshot == null || snapshot.subjects() == null) {
            throw new CatalogGroundingService.CatalogGroundingUnavailableException("Learning catalog snapshot is unavailable");
        }

        List<Clarification> clarifications = new ArrayList<>();
        SubjectResolution subjectResolution = resolveSubject(input.subjectHint(), input.levelHint(), snapshot.subjects());
        if (subjectResolution.clarification() != null) {
            clarifications.add(subjectResolution.clarification());
        }

        LevelResolution levelResolution = resolveLevel(input.levelHint(), subjectResolution.subject());
        if (levelResolution.clarification() != null) {
            clarifications.add(levelResolution.clarification());
        }
        if (input.teachingMode() == null) {
            clarifications.add(teachingModeClarification());
        }
        CatalogGroundingService.LocationResolution locationResolution =
                locationGroundingService.resolveLocation(input.teachingMode(), input.locationHint());
        GroundedLocation groundedLocation = locationResolution.location();
        if (locationResolution.clarification() != null) {
            Clarification locationClarification = locationResolution.clarification();
            boolean blocking = input.teachingMode() == TeachingMode.OFFLINE
                    && StringUtils.hasText(input.locationHint()) && groundedLocation == null;
            clarifications.add(new Clarification(locationClarification.field(), locationClarification.reason(),
                    blocking, locationClarification.question(), locationClarification.options(),
                    locationClarification.freeTextAllowed()));
        }
        clarifications.addAll(optionalClarifications(input));

        GroundedClassRequirement grounded = new GroundedClassRequirement(
                subjectResolution.subject() == null ? null : subjectItem(subjectResolution.subject()),
                levelResolution.level() == null || subjectResolution.subject() == null
                        ? null
                        : levelItem(levelResolution.level(), subjectResolution.subject()),
                input.teachingMode(),
                input.budget(),
                input.availableSchedules() == null ? List.of() : input.availableSchedules(),
                trimToNull(input.learningGoal()),
                input.weakTopics() == null ? List.of() : input.weakTopics(),
                input.classPreferences() == null ? List.of() : input.classPreferences(),
                input.teachingMode() == TeachingMode.ONLINE ? null : trimToNull(input.locationHint()),
                groundedLocation == null ? null : groundedLocation.provinceCode(),
                groundedLocation == null ? null : groundedLocation.communeCode()
        );

        boolean coreReady = grounded.subject() != null && grounded.level() != null && grounded.teachingMode() != null
                && !(input.teachingMode() == TeachingMode.OFFLINE
                    && StringUtils.hasText(input.locationHint()) && grounded.provinceCode() == null);
        return new GroundClassRequirementResponse(status(coreReady, clarifications), coreReady, grounded, List.copyOf(clarifications));
    }

    private SubjectResolution resolveSubject(String hint, String levelHint, List<LearningSubject> subjects) {
        List<String> normalizedHints = normalizedSubjectHints(hint);
        if (normalizedHints.isEmpty()) {
            return new SubjectResolution(null, new Clarification(
                    ClarificationField.SUBJECT,
                    ClarificationReason.MISSING,
                    true,
                    "Bạn muốn tìm lớp cho môn nào?",
                    List.of(),
                    true
            ));
        }

        List<LearningSubject> exact = subjects.stream()
                .filter(subject -> normalizedHints.stream()
                        .anyMatch(normalizedHint -> normalizedHint.equals(normalize(subject.name()))
                                || normalizedHint.equals(normalize(subject.code()))))
                .toList();
        SubjectResolution exactResolution = resolveSubjectCandidates(exact, levelHint);
        if (exactResolution != null) {
            return exactResolution;
        }

        List<LearningSubject> candidates = subjects.stream()
                .filter(subject -> normalizedHints.stream()
                        .anyMatch(normalizedHint -> containsMatch(normalizedHint, subject.name())
                                || containsMatch(normalizedHint, subject.code())))
                .toList();
        SubjectResolution candidateResolution = resolveSubjectCandidates(candidates, levelHint);
        if (candidateResolution != null) {
            return candidateResolution;
        }

        return new SubjectResolution(null, new Clarification(
                ClarificationField.SUBJECT,
                ClarificationReason.NOT_FOUND,
                true,
                "Chưa tìm thấy môn học phù hợp trong danh mục lớp đang hoạt động.",
                List.of(),
                true
        ));
    }

    private SubjectResolution resolveSubjectCandidates(List<LearningSubject> candidates, String levelHint) {
        if (candidates.isEmpty()) {
            return null;
        }
        if (candidates.size() == 1) {
            return new SubjectResolution(candidates.getFirst(), null);
        }

        String normalizedLevelHint = normalize(levelHint);
        if (normalizedLevelHint != null) {
            List<LearningSubject> levelScoped = candidates.stream()
                    .filter(subject -> subject.levels() != null && subject.levels().stream()
                            .anyMatch(level -> normalizedLevelHint.equals(normalize(level.name()))
                                    || normalizedLevelHint.equals(normalize(level.code()))
                                    || containsMatch(normalizedLevelHint, level.name())
                                    || containsMatch(normalizedLevelHint, level.code())))
                    .toList();
            if (levelScoped.size() == 1) {
                return new SubjectResolution(levelScoped.getFirst(), null);
            }
            if (levelScoped.size() > 1) {
                return ambiguousSubject(levelScoped);
            }
        }
        return ambiguousSubject(candidates);
    }

    private SubjectResolution ambiguousSubject(List<LearningSubject> candidates) {
        return new SubjectResolution(null, new Clarification(
                ClarificationField.SUBJECT,
                ClarificationReason.AMBIGUOUS,
                true,
                "Bạn muốn tìm lớp cho môn nào?",
                subjectOptions(candidates),
                false
        ));
    }

    private LevelResolution resolveLevel(String hint, LearningSubject subject) {
        if (subject == null) {
            return new LevelResolution(null, null);
        }
        List<LearningLevel> levels = subject.levels() == null ? List.of() : subject.levels();
        String normalizedHint = normalize(hint);
        if (normalizedHint == null) {
            return new LevelResolution(null, new Clarification(
                    ClarificationField.LEVEL,
                    ClarificationReason.MISSING,
                    true,
                    "Bạn muốn tìm lớp ở trình độ nào?",
                    levelOptions(subject, levels),
                    false
            ));
        }

        List<LearningLevel> exact = levels.stream()
                .filter(level -> normalizedHint.equals(normalize(level.name())) || normalizedHint.equals(normalize(level.code())))
                .toList();
        if (exact.size() == 1) {
            return new LevelResolution(exact.getFirst(), null);
        }
        if (exact.size() > 1) {
            return ambiguousLevel(subject, exact);
        }

        List<LearningLevel> candidates = levels.stream()
                .filter(level -> containsMatch(normalizedHint, level.name()) || containsMatch(normalizedHint, level.code()))
                .toList();
        if (candidates.size() == 1) {
            return new LevelResolution(candidates.getFirst(), null);
        }
        if (candidates.size() > 1) {
            return ambiguousLevel(subject, candidates);
        }

        return new LevelResolution(null, new Clarification(
                ClarificationField.LEVEL,
                ClarificationReason.INVALID_RELATIONSHIP,
                true,
                "Trình độ này chưa thuộc môn đã chọn. Bạn muốn tìm lớp ở trình độ nào?",
                levelOptions(subject, levels),
                false
        ));
    }

    private LevelResolution ambiguousLevel(LearningSubject subject, List<LearningLevel> candidates) {
        return new LevelResolution(null, new Clarification(
                ClarificationField.LEVEL,
                ClarificationReason.AMBIGUOUS,
                true,
                "Bạn muốn tìm lớp ở trình độ nào?",
                levelOptions(subject, candidates),
                false
        ));
    }

    private List<Clarification> optionalClarifications(ClassExtractedRequirement input) {
        List<Clarification> clarifications = new ArrayList<>();
        for (PreferredSchedule schedule : input.availableSchedules() == null ? List.<PreferredSchedule>of() : input.availableSchedules()) {
            if (schedule != null && schedule.dayOfWeek() != null && schedule.timeOfDayHint() != null
                    && (!StringUtils.hasText(schedule.startTime()) || !StringUtils.hasText(schedule.endTime()))) {
                clarifications.add(new Clarification(
                        ClarificationField.SCHEDULE,
                        ClarificationReason.OPTIONAL_REFINEMENT,
                        false,
                        "Bạn có muốn chọn giờ học cụ thể để lọc lịch lớp chính xác hơn không?",
                        List.of(),
                        true
                ));
                break;
            }
        }
        return clarifications;
    }

    private GroundingStatus status(boolean coreReady, List<Clarification> clarifications) {
        List<Clarification> blocking = clarifications.stream().filter(Clarification::blocking).toList();
        if (blocking.isEmpty()) {
            return coreReady ? GroundingStatus.GROUNDED : GroundingStatus.NEEDS_CLARIFICATION;
        }
        if (blocking.stream().anyMatch(clarification -> clarification.reason() == ClarificationReason.INVALID_RELATIONSHIP)) {
            return GroundingStatus.INVALID;
        }
        if (blocking.stream().anyMatch(clarification -> clarification.reason() == ClarificationReason.NOT_FOUND)) {
            return GroundingStatus.NOT_FOUND;
        }
        return GroundingStatus.NEEDS_CLARIFICATION;
    }

    private Clarification teachingModeClarification() {
        return new Clarification(
                ClarificationField.TEACHING_MODE,
                ClarificationReason.MISSING,
                true,
                "Bạn muốn học lớp trực tuyến hay trực tiếp?",
                List.of(
                        new ClarificationOption("ONLINE", null, "ONLINE", "Trực tuyến", null),
                        new ClarificationOption("OFFLINE", null, "OFFLINE", "Trực tiếp", null)
                ),
                false
        );
    }

    private List<ClarificationOption> subjectOptions(List<LearningSubject> subjects) {
        return subjects.stream()
                .sorted(Comparator.comparing(subject -> subject.name() == null ? "" : subject.name()))
                .map(subject -> new ClarificationOption(null, subject.id(), subject.code(), subject.name(), context(subject)))
                .toList();
    }

    private List<ClarificationOption> levelOptions(LearningSubject subject, List<LearningLevel> levels) {
        return levels.stream()
                .sorted(Comparator.comparing(level -> level.name() == null ? "" : level.name()))
                .map(level -> new ClarificationOption(null, level.id(), level.code(), level.name(), context(subject)))
                .toList();
    }

    private CatalogItem subjectItem(LearningSubject subject) {
        return new CatalogItem(subject.id(), subject.code(), subject.name(), context(subject));
    }

    private CatalogItem levelItem(LearningLevel level, LearningSubject subject) {
        return new CatalogItem(level.id(), level.code(), level.name(), context(subject));
    }

    private CatalogContext context(LearningSubject subject) {
        LearningCategory category = subject.category();
        return new CatalogContext(
                category == null ? null : reference(category.programType()),
                category == null ? null : reference(category.educationLevel()),
                category == null ? null : new CatalogReference(category.id(), category.code(), category.name())
        );
    }

    private CatalogReference reference(LearningOption option) {
        return option == null ? null : new CatalogReference(option.id(), option.code(), option.name());
    }

    private List<String> normalizedSubjectHints(String hint) {
        String normalized = normalize(hint);
        if (normalized == null) {
            return List.of();
        }
        LinkedHashSet<String> variants = new LinkedHashSet<>();
        addSubjectHintVariant(variants, normalized);
        addSubjectHintVariant(variants, canonicalSubjectHint(normalized));
        return List.copyOf(variants);
    }

    private String canonicalSubjectHint(String normalized) {
        if (normalized == null) {
            return null;
        }
        String canonical = normalized
                .replaceAll("^mon\\s+", "")
                .replaceAll("\\bhoc\\b", " ")
                .replaceAll("\\s+", " ")
                .trim();
        return canonical.isEmpty() ? null : canonical;
    }

    private void addSubjectHintVariant(LinkedHashSet<String> variants, String value) {
        if (value != null && value.length() >= 2) {
            variants.add(value);
        }
    }

    private boolean containsMatch(String normalizedHint, String value) {
        String normalizedValue = normalize(value);
        return normalizedHint != null && normalizedValue != null && normalizedValue.contains(normalizedHint);
    }

    private String normalize(String value) {
        String trimmed = trimToNull(value);
        if (trimmed == null) {
            return null;
        }
        String withoutDiacritics = DIACRITICS.matcher(Normalizer.normalize(trimmed, Normalizer.Form.NFD)).replaceAll("");
        String normalized = NON_ALNUM.matcher(withoutDiacritics.toLowerCase(Locale.ROOT)).replaceAll(" ").trim();
        return normalized.isEmpty() ? null : normalized.replaceAll("\\s+", " ");
    }

    private String trimToNull(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }

    private record SubjectResolution(LearningSubject subject, Clarification clarification) {
    }

    private record LevelResolution(LearningLevel level, Clarification clarification) {
    }
}
