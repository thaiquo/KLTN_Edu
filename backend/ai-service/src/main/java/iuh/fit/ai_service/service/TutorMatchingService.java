package iuh.fit.ai_service.service;

import iuh.fit.ai_service.client.TutorCandidateClient;
import iuh.fit.ai_service.dto.TutorMatchingDtos.AvailabilitySlot;
import iuh.fit.ai_service.dto.TutorMatchingDtos.ConstraintFilteringSummary;
import iuh.fit.ai_service.dto.TutorMatchingDtos.CriterionScore;
import iuh.fit.ai_service.dto.TutorMatchingDtos.MatchedSubject;
import iuh.fit.ai_service.dto.TutorMatchingDtos.MatchingInputEcho;
import iuh.fit.ai_service.dto.TutorMatchingDtos.PreferredScheduleRequest;
import iuh.fit.ai_service.dto.TutorMatchingDtos.ScoreBreakdown;
import iuh.fit.ai_service.dto.TutorMatchingDtos.ScoreComponent;
import iuh.fit.ai_service.dto.TutorMatchingDtos.SemanticScoreComponent;
import iuh.fit.ai_service.dto.TutorMatchingDtos.SubjectCapability;
import iuh.fit.ai_service.dto.TutorMatchingDtos.TeachingMode;
import iuh.fit.ai_service.dto.TutorMatchingDtos.TutorCandidate;
import iuh.fit.ai_service.dto.TutorMatchingDtos.TutorMatchResult;
import iuh.fit.ai_service.dto.TutorMatchingDtos.TutorMatchingRequest;
import iuh.fit.ai_service.dto.TutorMatchingDtos.TutorMatchingResponse;
import iuh.fit.ai_service.dto.RequirementAnalysisDtos.TimeOfDayHint;
import iuh.fit.ai_service.dto.RequirementAnalysisDtos.ConstraintMode;
import iuh.fit.ai_service.service.semantic.StudentSemanticSearchDtos.SemanticSearchRequest;
import iuh.fit.ai_service.service.semantic.StudentSemanticSearchDtos.SemanticSearchResult;
import iuh.fit.ai_service.service.semantic.StudentSemanticSearchDtos.SemanticSearchStatus;
import iuh.fit.ai_service.service.semantic.StudentSemanticSearchDtos.SemanticTutorCandidate;
import iuh.fit.ai_service.service.semantic.StudentSemanticSearchService;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.Normalizer;
import java.time.Duration;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class TutorMatchingService {
    private static final Logger log = LoggerFactory.getLogger(TutorMatchingService.class);
    private static final int SUBJECT_WEIGHT = 22;
    private static final int SCHEDULE_WEIGHT = 20;
    private static final int BUDGET_WEIGHT = 18;
    private static final int LOCATION_WEIGHT = 14;
    private static final int EXPERIENCE_WEIGHT = 16;
    private static final int RATING_WEIGHT = 12;
    private static final int SPECIALTY_WEIGHT = 34;
    private static final Pattern MIN_EXPERIENCE_PATTERN = Pattern.compile("\\b(?:tren|hon|tu|it nhat|toi thieu)\\s*(\\d{1,2})\\s*nam\\b");
    private static final Set<String> STOP_WORDS = Set.of(
            "toi", "em", "minh", "ban", "can", "muon", "tim", "gia", "su", "hoc", "day", "mon",
            "lop", "cap", "do", "va", "hoac", "de", "cho", "voi", "mot", "cac", "phan", "noi",
            "dung", "dang", "gap", "kho", "khan", "online", "offline", "truc", "tuyen", "tiep",
            "ngan", "sach", "buoi", "khoang", "uu", "tien", "co", "nhieu", "kinh", "nghiem"
    );
    private static final SemanticScoreComponent SEMANTIC_NOT_APPLIED = new SemanticScoreComponent(
            false,
            false,
            null,
            BigDecimal.ZERO.setScale(4, RoundingMode.HALF_UP),
            "Không có ngữ cảnh học tập đủ rõ để dùng truy hồi ngữ nghĩa; điểm được tính bằng các tiêu chí đã nêu."
    );

    private final TutorCandidateClient candidateClient;
    private final StudentSemanticSearchService semanticSearchService;
    private final HybridMatchingProperties hybridProperties;

    public TutorMatchingService(
            TutorCandidateClient candidateClient,
            StudentSemanticSearchService semanticSearchService,
            HybridMatchingProperties hybridProperties
    ) {
        this.candidateClient = candidateClient;
        this.semanticSearchService = semanticSearchService;
        this.hybridProperties = hybridProperties;
    }

    public TutorMatchingResponse match(TutorMatchingRequest request) {
        TutorMatchingRequest normalized = normalize(request);
        List<TutorCandidate> candidates = candidateClient.findCandidates(
                normalized.subjectId(),
                normalized.levelId(),
                normalized.teachingMode()
        );
        List<HardFilterDecision> hardFilterDecisions = candidates.stream()
                .map(candidate -> hardFilterDecision(normalized, candidate))
                .toList();
        List<TutorCandidate> rankingCandidates = hardFilterDecisions.stream()
                .filter(HardFilterDecision::accepted)
                .map(HardFilterDecision::candidate)
                .toList();
        int maxExperienceYears = rankingCandidates.stream()
                .map(candidate -> findMatchedCapability(normalized, candidate).orElse(null))
                .filter(java.util.Objects::nonNull)
                .map(SubjectCapability::experienceYears)
                .filter(java.util.Objects::nonNull)
                .mapToInt(Integer::intValue)
                .max()
                .orElse(0);

        List<ScoredTutorMatch> structuredResults = rankingCandidates.stream()
                .map(candidate -> scoreCandidate(normalized, candidate, maxExperienceYears))
                .flatMap(Optional::stream)
                .sorted(resultComparator())
                .toList();
        List<TutorMatchResult> results = applyHybridRanking(normalized, structuredResults).stream()
                .sorted(resultComparator())
                .map(ScoredTutorMatch::result)
                .toList();

        return new TutorMatchingResponse(
                new MatchingInputEcho(
                        normalized.subjectId(),
                        normalized.levelId(),
                        normalized.teachingMode(),
                        normalized.budgetMin(),
                        normalized.budgetMax(),
                        normalized.provinceCode(),
                        normalized.communeCode(),
                        normalized.preferredSchedules(),
                        normalized.learningGoal(),
                        normalized.weakTopics(),
                        normalized.tutorPreferences(),
                        normalized.scheduleConstraintMode(),
                        normalized.budgetConstraintMode()
                ),
                candidates.size(),
                results.size(),
                List.of(),
                results,
                constraintFilteringSummary(normalized, hardFilterDecisions)
        );
    }

    private HardFilterDecision hardFilterDecision(TutorMatchingRequest request, TutorCandidate candidate) {
        if (!isEligible(request, candidate)) {
            return new HardFilterDecision(candidate, true, false, false);
        }
        SubjectCapability capability = findMatchedCapability(request, candidate).orElse(null);
        boolean scheduleExcluded = request.scheduleConstraintMode() == ConstraintMode.HARD
                && hasSchedules(request)
                && !hardScheduleMatches(request.preferredSchedules(), candidate.availability());
        boolean budgetExcluded = request.budgetConstraintMode() == ConstraintMode.HARD
                && hasBudget(request)
                && !hardBudgetMatches(request.budgetMin(), request.budgetMax(), capability);
        return new HardFilterDecision(candidate, !scheduleExcluded && !budgetExcluded, scheduleExcluded, budgetExcluded);
    }

    private boolean hardScheduleMatches(
            List<PreferredScheduleRequest> requestedSchedules,
            List<AvailabilitySlot> availability
    ) {
        if (availability == null || availability.isEmpty()) return false;
        return safeList(requestedSchedules).stream().allMatch(requested ->
                safeList(availability).stream().anyMatch(available -> hardScheduleSlotMatches(requested, available)));
    }

    private boolean hardScheduleSlotMatches(PreferredScheduleRequest requested, AvailabilitySlot available) {
        if (requested == null || requested.dayOfWeek() == null || available == null
                || !requested.dayOfWeek().equals(available.dayOfWeek())) return false;
        LocalTime availableStart = parseTime(available.startTime());
        LocalTime availableEnd = parseTime(available.endTime());
        if (availableStart == null || availableEnd == null || !availableStart.isBefore(availableEnd)) return false;
        if (StringUtils.hasText(requested.startTime()) && StringUtils.hasText(requested.endTime())) {
            LocalTime requestedStart = parseTime(requested.startTime());
            LocalTime requestedEnd = parseTime(requested.endTime());
            return requestedStart != null && requestedEnd != null
                    && !availableStart.isAfter(requestedStart) && !availableEnd.isBefore(requestedEnd);
        }
        return requested.timeOfDayHint() == null
                || overlapsTimeOfDay(availableStart, availableEnd, requested.timeOfDayHint());
    }

    private boolean hardBudgetMatches(
            BigDecimal budgetMin,
            BigDecimal budgetMax,
            SubjectCapability capability
    ) {
        if (capability == null || capability.tuitionMin() == null || capability.tuitionMax() == null) return false;
        boolean belowMaximum = budgetMax == null || capability.tuitionMin().compareTo(budgetMax) <= 0;
        boolean aboveMinimum = budgetMin == null || capability.tuitionMax().compareTo(budgetMin) >= 0;
        return belowMaximum && aboveMinimum;
    }

    private ConstraintFilteringSummary constraintFilteringSummary(
            TutorMatchingRequest request,
            List<HardFilterDecision> decisions
    ) {
        int scheduleExcluded = (int) decisions.stream().filter(HardFilterDecision::scheduleExcluded).count();
        int budgetExcluded = (int) decisions.stream().filter(HardFilterDecision::budgetExcluded).count();
        List<String> reasons = new ArrayList<>();
        List<String> suggestions = new ArrayList<>();
        if (scheduleExcluded > 0) {
            reasons.add(scheduleExcluded + " gia sư không bao phủ toàn bộ lịch bắt buộc.");
            suggestions.add("Mở rộng ngày hoặc khung giờ bắt buộc.");
        }
        if (budgetExcluded > 0) {
            reasons.add(budgetExcluded + " gia sư không có học phí giao với ngân sách bắt buộc.");
            suggestions.add("Tăng ngân sách tối đa hoặc mở rộng khoảng ngân sách.");
        }
        return new ConstraintFilteringSummary(
                request.scheduleConstraintMode(), request.budgetConstraintMode(),
                scheduleExcluded, budgetExcluded, List.copyOf(reasons), List.copyOf(suggestions));
    }

    private Optional<ScoredTutorMatch> scoreCandidate(
            TutorMatchingRequest request,
            TutorCandidate candidate,
            int maxExperienceYears
    ) {
        Optional<SubjectCapability> matchedCapability = findMatchedCapability(request, candidate);
        if (matchedCapability.isEmpty() || !isEligible(request, candidate)) {
            return Optional.empty();
        }

        SubjectCapability capability = matchedCapability.get();
        List<String> missingData = new ArrayList<>();
        ScoringContext context = scoringContext(request);
        List<CriterionDraft> drafts = new ArrayList<>();
        drafts.add(new CriterionDraft(
                "subjectLevel",
                "Môn học và trình độ",
                subjectLevelRequested(request, capability),
                "Gia sư có hồ sơ được duyệt cho đúng môn và cấp độ đã chọn.",
                SUBJECT_WEIGHT,
                1.0,
                "MATCH",
                "Môn học, cấp độ và hình thức học là điều kiện lọc bắt buộc trước khi tính điểm."
        ));

        ScoreComponent schedule = inactiveComponent("Người học chưa nêu lịch học; lịch không tham gia mẫu số điểm.");
        if (hasSchedules(request)) {
            schedule = scheduleScore(request.preferredSchedules(), candidate.availability(), missingData);
            drafts.add(criterionFromComponent(
                    "schedule",
                    "Lịch học",
                    scheduleRequested(request.preferredSchedules()),
                    scheduleEvidence(schedule, candidate.availability()),
                    SCHEDULE_WEIGHT,
                    schedule
            ));
        }

        ScoreComponent budget = inactiveComponent("Người học chưa nêu ngân sách; học phí không tham gia mẫu số điểm.");
        if (hasBudget(request)) {
            budget = budgetScore(request.budgetMin(), request.budgetMax(), capability, missingData);
            drafts.add(criterionFromComponent(
                    "budget",
                    "Ngân sách",
                    budgetRequested(request.budgetMin(), request.budgetMax()),
                    budgetEvidence(capability),
                    BUDGET_WEIGHT,
                    budget
            ));
        }

        ScoreComponent location = inactiveComponent("Không có yêu cầu khu vực offline; vị trí không tham gia mẫu số điểm.");
        if (request.teachingMode() == TeachingMode.OFFLINE && StringUtils.hasText(request.provinceCode())) {
            location = locationScore(request, candidate, missingData);
            drafts.add(criterionFromComponent(
                    "location",
                    "Khu vực học trực tiếp",
                    locationRequested(request),
                    locationEvidence(candidate),
                    LOCATION_WEIGHT,
                    location
            ));
        }

        ScoreComponent experience = inactiveComponent("Người học chưa nêu yêu cầu kinh nghiệm; kinh nghiệm chỉ dùng để sắp xếp phụ.");
        if (context.experienceRequested()) {
            experience = experienceScore(
                    capability.experienceYears(), context.minExperienceYears(), maxExperienceYears, missingData);
            drafts.add(criterionFromComponent(
                    "experience",
                    "Kinh nghiệm",
                    context.minExperienceYears() == null
                            ? "Ưu tiên gia sư có nhiều năm kinh nghiệm"
                            : "Tối thiểu " + context.minExperienceYears() + " năm",
                    capability.experienceYears() == null ? "Gia sư chưa công bố số năm kinh nghiệm." : capability.experienceYears() + " năm kinh nghiệm",
                    EXPERIENCE_WEIGHT,
                    experience
            ));
        }

        ScoreComponent rating = inactiveComponent("Người học chưa nêu yêu cầu đánh giá; đánh giá chỉ dùng để sắp xếp phụ.");
        if (context.ratingRequested()) {
            rating = ratingScore(candidate.averageRating(), candidate.reviewCount(), missingData);
            drafts.add(criterionFromComponent(
                    "ratingConfidence",
                    "Độ tin cậy đánh giá",
                    "Ưu tiên hồ sơ có đánh giá tốt",
                    ratingEvidence(candidate),
                    RATING_WEIGHT,
                    rating
            ));
        }

        SpecialtyDraft specialty = SpecialtyDraft.inactive();
        if (context.hasSemanticContext()) {
            specialty = specialtyScore(context, capability, candidate, null, 0);
            drafts.add(specialty.toCriterion(SPECIALTY_WEIGHT));
        }

        ScoreResult score = score(drafts);
        MatchExplanation explanation = buildExplanation(request, context, candidate, capability, score.criteria());
        ScoreBreakdown breakdown = new ScoreBreakdown(
                dynamicComponent(schedule, score, "schedule"),
                dynamicComponent(budget, score, "budget"),
                dynamicComponent(location, score, "location"),
                dynamicComponent(experience, score, "experience"),
                dynamicComponent(rating, score, "ratingConfidence"),
                SEMANTIC_NOT_APPLIED,
                score.rawScore(),
                score.weights(),
                score.criteria(),
                score.totalWeight()
        );

        TutorMatchResult result = new TutorMatchResult(
                candidate.tutorId(),
                candidate.userId(),
                candidate.fullName(),
                candidate.avatarUrl(),
                candidate.bio(),
                candidate.location(),
                candidate.teachingModes(),
                toMatchedSubject(request.levelId(), capability),
                candidate.startingTuition(),
                candidate.availability() == null ? List.of() : candidate.availability(),
                safeRating(candidate.averageRating()),
                safeReviewCount(candidate.reviewCount()),
                candidate.publishedClassCount() == null ? 0L : candidate.publishedClassCount(),
                score.matchPercentage(),
                breakdown,
                explanation.matchingReasons(),
                explanation.mismatchReasons(),
                List.copyOf(missingData),
                List.of()
        );
        return Optional.of(new ScoredTutorMatch(
                result,
                score.rawScore(),
                score.rawScore(),
                specialty.normalizedSignal(),
                BigDecimal.ZERO.setScale(4, RoundingMode.HALF_UP),
                candidate,
                capability
        ));
    }

    private List<ScoredTutorMatch> applyHybridRanking(TutorMatchingRequest request, List<ScoredTutorMatch> structuredResults) {
        if (structuredResults.isEmpty()
                || !hybridProperties.semanticMatchingEnabled()
                || !scoringContext(request).hasSemanticContext()) {
            return structuredResults;
        }

        SemanticSearchResult semanticResult;
        try {
            semanticResult = semanticSearchService.search(toSemanticRequest(request, structuredResults));
        } catch (RuntimeException exception) {
            log.warn("Semantic tutor matching is unavailable; falling back to structured matching: {}",
                    exception.getClass().getSimpleName());
            return applySemanticFallback(structuredResults, SemanticSearchStatus.QDRANT_UNAVAILABLE);
        }
        if (semanticResult == null || semanticResult.status() != SemanticSearchStatus.APPLICABLE) {
            SemanticSearchStatus status = semanticResult == null
                    ? SemanticSearchStatus.QDRANT_UNAVAILABLE
                    : semanticResult.status();
            return applySemanticFallback(structuredResults, status);
        }
        if (semanticResult.candidates() == null || semanticResult.candidates().isEmpty()) {
            log.warn("Semantic tutor index returned no candidates; falling back to structured matching.");
            return applySemanticFallback(structuredResults, SemanticSearchStatus.NO_VALID_SEMANTIC_HITS);
        }

        Map<Long, SemanticCandidateRank> semanticByTutorId = semanticRanks(semanticResult.candidates());
        return structuredResults.stream()
                .map(result -> applySemanticRankBoost(request, result, semanticByTutorId.get(result.result().tutorId())))
                .toList();
    }

    private List<ScoredTutorMatch> applySemanticFallback(
            List<ScoredTutorMatch> structuredResults,
            SemanticSearchStatus status
    ) {
        String policy = switch (status) {
            case NO_CONTEXT, NOT_APPLICABLE -> "Không có ngữ cảnh học tập đủ rõ để dùng truy hồi ngữ nghĩa; kết quả dùng điểm hồ sơ.";
            case INDEX_EMPTY -> "Chỉ mục ngữ nghĩa đang trống; kết quả tạm thời dùng điểm hồ sơ có cấu trúc.";
            case QDRANT_UNAVAILABLE -> "Kho vector ngữ nghĩa tạm thời không khả dụng; kết quả dùng điểm hồ sơ có cấu trúc.";
            case EMBEDDING_FAILURE -> "Không thể tạo embedding cho yêu cầu này; kết quả dùng điểm hồ sơ có cấu trúc.";
            case NO_VALID_SEMANTIC_HITS -> "Không có kết quả ngữ nghĩa hợp lệ sau kiểm tra hồ sơ; giữ nguyên điểm có cấu trúc.";
            case APPLICABLE -> "Truy hồi ngữ nghĩa khả dụng.";
        };
        boolean applicable = status != SemanticSearchStatus.NO_CONTEXT && status != SemanticSearchStatus.NOT_APPLICABLE;
        return structuredResults.stream()
                .map(scored -> withSemanticComponent(scored, new SemanticScoreComponent(
                        applicable,
                        false,
                        null,
                        BigDecimal.ZERO.setScale(4, RoundingMode.HALF_UP),
                        policy,
                        status.name()
                )))
                .toList();
    }

    private ScoredTutorMatch withSemanticComponent(ScoredTutorMatch scored, SemanticScoreComponent semantic) {
        TutorMatchResult current = scored.result();
        ScoreBreakdown old = current.scoreBreakdown();
        ScoreBreakdown breakdown = new ScoreBreakdown(
                old.schedule(), old.budget(), old.location(), old.experience(), old.ratingConfidence(), semantic,
                old.rawScore(), old.weights(), old.criteria(), old.totalWeight(), old.baseWeightSum(), old.normalizedWeightSum()
        );
        TutorMatchResult updated = new TutorMatchResult(
                current.tutorId(), current.userId(), current.fullName(), current.avatarUrl(), current.bio(),
                current.location(), current.teachingModes(), current.matchedSubject(), current.startingTuition(),
                current.availability(), current.averageRating(), current.reviewCount(), current.publishedClassCount(),
                current.matchPercentage(), breakdown, current.matchingReasons(), current.mismatchReasons(),
                current.missingData(), current.relaxedCriteria()
        );
        return new ScoredTutorMatch(updated, scored.structuredScore(), scored.hybridScore(), scored.semanticSignal(), scored.semanticBoost(),
                scored.candidate(), scored.capability());
    }

    private SemanticSearchRequest toSemanticRequest(TutorMatchingRequest request, List<ScoredTutorMatch> structuredResults) {
        MatchedSubject matchedSubject = structuredResults.getFirst().result().matchedSubject();
        return new SemanticSearchRequest(
                request.subjectId(),
                matchedSubject == null ? null : matchedSubject.subjectName(),
                request.levelId(),
                matchedSubject == null ? null : matchedSubject.levelName(),
                request.teachingMode(),
                request.learningGoal(),
                request.weakTopics(),
                request.tutorPreferences(),
                null
        );
    }

    private Map<Long, SemanticCandidateRank> semanticRanks(List<SemanticTutorCandidate> candidates) {
        Map<Long, SemanticCandidateRank> ranks = new LinkedHashMap<>();
        int count = candidates.size();
        for (int index = 0; index < count; index++) {
            SemanticTutorCandidate candidate = candidates.get(index);
            if (candidate.tutorId() == null) {
                continue;
            }
            double normalizedRank = count <= 1 ? 1.0 : 1.0 - (index / (double) (count - 1));
            ranks.putIfAbsent(candidate.tutorId(), new SemanticCandidateRank(candidate, round(normalizedRank)));
        }
        return ranks;
    }

    private ScoredTutorMatch applySemanticRankBoost(TutorMatchingRequest request, ScoredTutorMatch scored,
                                                   SemanticCandidateRank semanticRank) {
        TutorMatchResult current = scored.result();
        ScoreBreakdown currentBreakdown = current.scoreBreakdown();
        SemanticScoreComponent semantic;
        Double semanticSignal = null;
        BigDecimal boost = BigDecimal.ZERO.setScale(4, RoundingMode.HALF_UP);
        BigDecimal specialtyIncrement = BigDecimal.ZERO.setScale(4, RoundingMode.HALF_UP);
        List<CriterionScore> criteria = currentBreakdown.criteria();
        if (semanticRank != null && negativeOnlyTopicEvidence(request.weakTopics(),
                current.matchedSubject() == null ? null : current.matchedSubject().description(), current.bio())) {
            semantic = new SemanticScoreComponent(
                    true, false, null, boost,
                    "Truy hồi ngữ nghĩa có kết quả nhưng hồ sơ chỉ nhắc chủ đề trong ngữ cảnh hạn chế; không cộng điểm ngữ nghĩa."
            );
        } else if (semanticRank == null) {
            semantic = new SemanticScoreComponent(
                    true,
                    false,
                    null,
                    BigDecimal.ZERO.setScale(4, RoundingMode.HALF_UP),
                    "Không có vector ngữ nghĩa đã xác thực cho gia sư này; giữ điểm theo bằng chứng hồ sơ."
            );
        } else {
            semanticSignal = semanticRank.normalizedSignal();
            CriterionScore oldSpecialty = criteria.stream()
                    .filter(criterion -> "specialty".equals(criterion.criterion()))
                    .findFirst().orElse(null);
            if (oldSpecialty != null && oldSpecialty.weight() > 0) {
                SpecialtyDraft semanticSpecialty = specialtyScore(scoringContext(request), scored.capability(),
                        scored.candidate(), semanticRank, oldSpecialty.weight());
                BigDecimal newContribution = BigDecimal.valueOf(semanticSpecialty.normalizedScore())
                        .multiply(BigDecimal.valueOf(oldSpecialty.weight()))
                        .setScale(4, RoundingMode.HALF_UP);
                specialtyIncrement = newContribution.subtract(oldSpecialty.contribution()).max(BigDecimal.ZERO)
                        .setScale(4, RoundingMode.HALF_UP);
                CriterionScore updatedSpecialty = new CriterionScore(
                        oldSpecialty.criterion(), oldSpecialty.label(), oldSpecialty.requested(),
                        semanticSpecialty.evidence(), oldSpecialty.weight(), round(semanticSpecialty.normalizedScore()),
                        newContribution, semanticSpecialty.status(), semanticSpecialty.policy());
                criteria = criteria.stream().map(item -> item == oldSpecialty ? updatedSpecialty : item).toList();
            }
            boost = BigDecimal.valueOf(semanticSignal)
                    .multiply(BigDecimal.valueOf(Math.max(0.0, hybridProperties.maxSemanticRankBoost() - 1.0)))
                    .setScale(4, RoundingMode.HALF_UP);
            semantic = new SemanticScoreComponent(
                    true,
                    boost.compareTo(BigDecimal.ZERO) > 0,
                    semanticSignal,
                    boost,
                    "Ứng viên ngữ nghĩa đã xác thực: tối đa một điểm cho specialty và phần còn lại cho thứ hạng; cosine thô không được đổi thành phần trăm."
            );
        }
        BigDecimal hybridScore = scored.structuredScore().add(specialtyIncrement).add(boost)
                .setScale(4, RoundingMode.HALF_UP);
        ScoreBreakdown breakdown = new ScoreBreakdown(
                currentBreakdown.schedule(),
                currentBreakdown.budget(),
                currentBreakdown.location(),
                currentBreakdown.experience(),
                currentBreakdown.ratingConfidence(),
                semantic,
                currentBreakdown.rawScore().add(specialtyIncrement),
                currentBreakdown.weights(),
                criteria,
                currentBreakdown.totalWeight()
        );
        TutorMatchResult updated = new TutorMatchResult(
                current.tutorId(),
                current.userId(),
                current.fullName(),
                current.avatarUrl(),
                current.bio(),
                current.location(),
                current.teachingModes(),
                current.matchedSubject(),
                current.startingTuition(),
                current.availability(),
                current.averageRating(),
                current.reviewCount(),
                current.publishedClassCount(),
                percentage(hybridScore),
                breakdown,
                semantic.used()
                        ? distinctLimited(java.util.stream.Stream.concat(
                                current.matchingReasons().stream(),
                                java.util.stream.Stream.of("Tìm kiếm ngữ nghĩa đã tham gia và cộng "
                                 + semantic.rankBoost() + " điểm thứ hạng từ bằng chứng Qdrant hợp lệ; "
                                 + specialtyIncrement + " điểm thuộc tiêu chí specialty."))
                                .toList(), 5)
                        : current.matchingReasons(),
                current.mismatchReasons(),
                current.missingData(),
                current.relaxedCriteria()
        );
        return new ScoredTutorMatch(updated, scored.structuredScore(), hybridScore, semanticSignal, boost,
                scored.candidate(), scored.capability());
    }

    private boolean isEligible(TutorMatchingRequest request, TutorCandidate candidate) {
        return candidate != null
                && candidate.approvedOrVerified()
                && candidate.teachingModes() != null
                && candidate.teachingModes().stream().anyMatch(mode -> mode.equalsIgnoreCase(request.teachingMode().name()))
                && findMatchedCapability(request, candidate).isPresent();
    }

    private Optional<SubjectCapability> findMatchedCapability(TutorMatchingRequest request, TutorCandidate candidate) {
        if (candidate == null || candidate.subjects() == null) {
            return Optional.empty();
        }
        return candidate.subjects().stream()
                .filter(capability -> request.subjectId().equals(capability.subjectId()))
                .filter(capability -> capability.levels() != null
                        && capability.levels().stream().anyMatch(level -> request.levelId().equals(level.levelId())))
                .max(Comparator
                        .comparing((SubjectCapability capability) -> budgetScoreValue(request.budgetMin(), request.budgetMax(), capability))
                        .thenComparing(capability -> capability.experienceYears() == null ? 0 : capability.experienceYears()));
    }

    private ScoreComponent budgetScore(BigDecimal budgetMin, BigDecimal budgetMax, SubjectCapability capability, List<String> missingData) {
        double score = budgetScoreValue(budgetMin, budgetMax, capability);
        String policy;
        if (capability.tuitionMin() == null || capability.tuitionMax() == null) {
            policy = "Gia sư chưa công bố học phí cho môn này; dùng điểm thấp có kiểm soát.";
            missingData.add("tutorTuition");
        } else if (score >= 0.95) {
            policy = "Khoảng học phí của gia sư giao với ngân sách đã nêu.";
        } else if (score >= 0.55) {
            policy = "Học phí của gia sư gần với ngân sách nhưng chưa khớp hoàn toàn.";
        } else {
            policy = "Học phí của gia sư nằm xa ngân sách đã nêu.";
        }
        return component(BUDGET_WEIGHT, score, policy);
    }

    private double budgetScoreValue(BigDecimal budgetMin, BigDecimal budgetMax, SubjectCapability capability) {
        if (budgetMin == null && budgetMax == null) {
            return 1.0;
        }
        if (capability == null || capability.tuitionMin() == null || capability.tuitionMax() == null) {
            return 0.45;
        }

        BigDecimal tutorMin = capability.tuitionMin();
        BigDecimal tutorMax = capability.tuitionMax();
        if (budgetMax == null) {
            if (tutorMax.compareTo(budgetMin) >= 0) {
                return tutorMin.compareTo(budgetMin) >= 0 ? 1.0 : 0.85;
            }
            return budgetGapScore(budgetMin.subtract(tutorMax), budgetMin);
        }
        BigDecimal studentMin = budgetMin == null ? BigDecimal.ZERO : budgetMin;
        BigDecimal studentMax = budgetMax;

        if (rangesOverlap(studentMin, studentMax, tutorMin, tutorMax)) {
            BigDecimal overlapStart = studentMin.max(tutorMin);
            BigDecimal overlapEnd = studentMax.min(tutorMax);
            BigDecimal overlap = overlapEnd.subtract(overlapStart).max(BigDecimal.ZERO);
            BigDecimal studentWidth = studentMax.subtract(studentMin).max(BigDecimal.ONE);
            double coverage = clamp(overlap.divide(studentWidth, 6, RoundingMode.HALF_UP).doubleValue());
            return Math.max(0.85, Math.min(1.0, 0.85 + coverage * 0.15));
        }

        BigDecimal gap = tutorMin.compareTo(studentMax) > 0
                ? tutorMin.subtract(studentMax)
                : studentMin.subtract(tutorMax);
        return budgetGapScore(gap, studentMax);
    }

    private double budgetGapScore(BigDecimal gap, BigDecimal referenceAmount) {
        BigDecimal reference = referenceAmount.max(BigDecimal.ONE);
        double ratio = gap.divide(reference, 6, RoundingMode.HALF_UP).doubleValue();
        if (ratio <= 0.10) {
            return 0.70;
        }
        if (ratio <= 0.25) {
            return 0.45;
        }
        if (ratio <= 0.50) {
            return 0.20;
        }
        return 0.05;
    }

    private ScoreComponent scheduleScore(List<PreferredScheduleRequest> preferredSchedules, List<AvailabilitySlot> availability,
                                         List<String> missingData) {
        if (availability == null || availability.isEmpty()) {
            missingData.add("tutorAvailability");
            return component(SCHEDULE_WEIGHT, 0.35, "Gia sư chưa công bố lịch rảnh; điểm lịch được giữ thấp có kiểm soát.");
        }

        double total = 0.0;
        for (PreferredScheduleRequest requested : preferredSchedules) {
            double best = availability.stream()
                    .mapToDouble(slot -> scheduleSlotScore(requested, slot))
                    .max()
                    .orElse(0.0);
            total += best;
        }
        double score = total / preferredSchedules.size();
        String policy = score >= 0.95
                ? "Lịch rảnh của gia sư bao phủ các khung giờ đã nêu."
                : score > 0.0
                ? "Lịch rảnh của gia sư trùng một phần với các khung giờ đã nêu."
                : "Lịch rảnh của gia sư chưa trùng khung giờ đã nêu.";
        return component(SCHEDULE_WEIGHT, score, policy);
    }

    private double scheduleSlotScore(PreferredScheduleRequest requested, AvailabilitySlot available) {
        if (requested == null || available == null || !requested.dayOfWeek().equals(available.dayOfWeek())) {
            return 0.0;
        }
        LocalTime availableStart = parseTime(available.startTime());
        LocalTime availableEnd = parseTime(available.endTime());
        if (availableStart == null || availableEnd == null || !availableStart.isBefore(availableEnd)) {
            return 0.0;
        }
        if (!StringUtils.hasText(requested.startTime()) || !StringUtils.hasText(requested.endTime())) {
            if (requested.timeOfDayHint() == null) {
                return 0.80;
            }
            return overlapsTimeOfDay(availableStart, availableEnd, requested.timeOfDayHint()) ? 1.0 : 0.0;
        }
        LocalTime requestedStart = LocalTime.parse(requested.startTime());
        LocalTime requestedEnd = LocalTime.parse(requested.endTime());
        if (!availableStart.isAfter(requestedStart) && !availableEnd.isBefore(requestedEnd)) {
            return 1.0;
        }
        LocalTime overlapStart = requestedStart.isAfter(availableStart) ? requestedStart : availableStart;
        LocalTime overlapEnd = requestedEnd.isBefore(availableEnd) ? requestedEnd : availableEnd;
        if (!overlapStart.isBefore(overlapEnd)) {
            return 0.0;
        }
        long requestedMinutes = Math.max(1, Duration.between(requestedStart, requestedEnd).toMinutes());
        long overlapMinutes = Duration.between(overlapStart, overlapEnd).toMinutes();
        return clamp((overlapMinutes / (double) requestedMinutes) * 0.75);
    }

    private boolean overlapsTimeOfDay(LocalTime availableStart, LocalTime availableEnd, TimeOfDayHint hint) {
        LocalTime start = switch (hint) {
            case MORNING -> LocalTime.of(5, 0);
            case AFTERNOON -> LocalTime.NOON;
            case EVENING -> LocalTime.of(18, 0);
            case NIGHT -> LocalTime.of(22, 0);
        };
        LocalTime end = switch (hint) {
            case MORNING -> LocalTime.NOON;
            case AFTERNOON -> LocalTime.of(18, 0);
            case EVENING -> LocalTime.of(22, 0);
            case NIGHT -> LocalTime.MAX;
        };
        return availableStart.isBefore(end) && availableEnd.isAfter(start);
    }

    private ScoreComponent locationScore(TutorMatchingRequest request, TutorCandidate candidate, List<String> missingData) {
        if (candidate.location() == null || !StringUtils.hasText(candidate.location().provinceCode())) {
            missingData.add("tutorLocation");
            return component(LOCATION_WEIGHT, 0.40, "Gia sư chưa công bố khu vực an toàn.");
        }
        boolean sameProvince = request.provinceCode().equalsIgnoreCase(candidate.location().provinceCode());
        boolean requestedCommune = StringUtils.hasText(request.communeCode());
        boolean sameCommune = requestedCommune
                && StringUtils.hasText(candidate.location().communeCode())
                && request.communeCode().equalsIgnoreCase(candidate.location().communeCode());
        if (sameCommune) {
            return component(LOCATION_WEIGHT, 1.0, "Gia sư ở đúng phường/xã đã nêu.");
        }
        if (sameProvince) {
            return component(LOCATION_WEIGHT, requestedCommune ? 0.75 : 0.85, "Gia sư ở đúng tỉnh/thành đã nêu.");
        }
        return component(LOCATION_WEIGHT, 0.15, "Gia sư ở ngoài tỉnh/thành đã nêu.");
    }

    private ScoreComponent experienceScore(
            Integer experienceYears,
            Integer minExperienceYears,
            int maxExperienceYears,
            List<String> missingData
    ) {
        if (experienceYears == null) {
            missingData.add("experienceYears");
            return component(EXPERIENCE_WEIGHT, 0.50, "Gia sư chưa công bố số năm kinh nghiệm.");
        }
        double score = minExperienceYears == null
                ? (maxExperienceYears <= 0 ? 0.50 : clamp(experienceYears / (double) maxExperienceYears))
                : clamp(experienceYears / (double) minExperienceYears);
        String policy = minExperienceYears == null
                ? "Số năm kinh nghiệm được so sánh tương đối trong tập gia sư đủ điều kiện."
                : experienceYears >= minExperienceYears
                ? "Gia sư đáp ứng yêu cầu số năm kinh nghiệm."
                : "Gia sư có ít kinh nghiệm hơn mức người học mong muốn.";
        return component(EXPERIENCE_WEIGHT, score, policy);
    }

    private ScoreComponent ratingScore(Double averageRating, Long reviewCount, List<String> missingData) {
        long reviews = reviewCount == null ? 0 : reviewCount;
        if (reviews <= 0 || averageRating == null || averageRating <= 0.0) {
            missingData.add("reviews");
            return component(RATING_WEIGHT, 0.58, "Chưa có đánh giá; không coi đây là tín hiệu xấu tuyệt đối.");
        }
        double priorRating = 4.2;
        double priorWeight = 5.0;
        double adjusted = ((averageRating * reviews) + (priorRating * priorWeight)) / (reviews + priorWeight);
        double score = clamp((adjusted - 3.0) / 2.0);
        return component(RATING_WEIGHT, score, "Điểm đánh giá được hiệu chỉnh theo số lượng review để tránh phóng đại hồ sơ ít dữ liệu.");
    }

    private SpecialtyDraft specialtyScore(ScoringContext context, SubjectCapability capability, TutorCandidate candidate,
                                         SemanticCandidateRank semanticRank, int normalizedWeight) {
        String evidenceText = normalize(String.join(" ",
                affirmativeClauses(capability.description()),
                nullToEmpty(capability.subjectName()),
                nullToEmpty(capability.categoryName()),
                affirmativeClauses(candidate.bio()),
                nullToEmpty(candidate.fullName())
        ));
        double lexicalScore = lexicalSpecialtyScore(context, evidenceText);
        double score = lexicalScore;
        Double semanticSignal = null;
        String evidence = lexicalEvidence(lexicalScore);
        String policy = "So khớp mục tiêu/chủ đề yếu với mô tả hồ sơ gia sư.";
        if (semanticRank != null) {
            semanticSignal = semanticRank.normalizedSignal();
            score = Math.min(1.0, score + semanticSignal / Math.max(1, normalizedWeight));
            evidence = "Truy hồi ngữ nghĩa xác nhận hồ sơ có nội dung gần với mục tiêu học tập đã nêu.";
            policy = "Ngữ nghĩa bổ sung tối đa một điểm vào tiêu chí specialty trong cùng giới hạn điểm semantic.";
        }
        return new SpecialtyDraft(
                context.semanticText(),
                evidence,
                score,
                statusFor(score),
                policy,
                semanticSignal
        );
    }

    private double lexicalSpecialtyScore(ScoringContext context, String evidenceText) {
        Set<String> evidenceTerms = new LinkedHashSet<>(significantTerms(evidenceText));
        if (evidenceTerms.isEmpty()) {
            return 0.55;
        }

        List<SpecialtyTermGroup> groups = List.of(
                new SpecialtyTermGroup(String.join(" ", context.weakTopics()), 6),
                new SpecialtyTermGroup(context.learningGoal(), 3),
                new SpecialtyTermGroup(String.join(" ", context.tutorPreferences()), 2)
        );
        double weightedScore = 0.0;
        int totalWeight = 0;
        for (SpecialtyTermGroup group : groups) {
            List<String> terms = significantTerms(group.text());
            if (terms.isEmpty()) {
                continue;
            }
            weightedScore += lexicalGroupScore(terms, evidenceTerms) * group.weight();
            totalWeight += group.weight();
        }
        return totalWeight == 0 ? 0.55 : clamp(weightedScore / totalWeight);
    }

    private double lexicalGroupScore(List<String> terms, Set<String> evidenceTerms) {
        long matched = terms.stream().filter(evidenceTerms::contains).count();
        if (matched == 0) {
            return 0.55;
        }
        double ratio = matched / (double) terms.size();
        if (ratio >= 0.60) {
            return 0.92;
        }
        return clamp(0.62 + ratio * 0.28);
    }

    private List<String> significantTerms(String value) {
        LinkedHashSet<String> terms = new LinkedHashSet<>();
        for (String token : normalize(value).split("[^a-z0-9]+")) {
            if (token.length() >= 3 && !STOP_WORDS.contains(token)) {
                terms.add(token);
            }
        }
        return List.copyOf(terms);
    }

    private ScoreResult score(List<CriterionDraft> drafts) {
        int totalBase = drafts.stream().mapToInt(CriterionDraft::baseWeight).sum();
        if (totalBase <= 0) {
            totalBase = 1;
        }
        List<CriterionScore> criteria = new ArrayList<>();
        Map<String, Integer> weights = new LinkedHashMap<>();
        BigDecimal raw = BigDecimal.ZERO.setScale(4, RoundingMode.HALF_UP);
        int assignedWeight = 0;
        for (int index = 0; index < drafts.size(); index++) {
            CriterionDraft draft = drafts.get(index);
            int weight = index == drafts.size() - 1
                    ? 100 - assignedWeight
                    : BigDecimal.valueOf(draft.baseWeight())
                    .multiply(BigDecimal.valueOf(100))
                    .divide(BigDecimal.valueOf(totalBase), 0, RoundingMode.HALF_UP)
                    .intValue();
            assignedWeight += weight;
            BigDecimal contribution = BigDecimal.valueOf(clamp(draft.normalizedScore()))
                    .multiply(BigDecimal.valueOf(weight))
                    .setScale(4, RoundingMode.HALF_UP);
            raw = raw.add(contribution).setScale(4, RoundingMode.HALF_UP);
            weights.put(draft.criterion(), weight);
            criteria.add(new CriterionScore(
                    draft.criterion(),
                    draft.label(),
                    draft.requested(),
                    draft.evidence(),
                    weight,
                    round(draft.normalizedScore()),
                    contribution,
                    draft.status(),
                    draft.policy()
            ));
        }
        int matchPercentage = raw.setScale(0, RoundingMode.HALF_UP).intValue();
        return new ScoreResult(
                raw,
                Math.max(0, Math.min(100, matchPercentage)),
                new LinkedHashMap<>(weights),
                List.copyOf(criteria),
                BigDecimal.valueOf(totalBase).setScale(4, RoundingMode.HALF_UP)
        );
    }

    private CriterionDraft criterionFromComponent(String criterion, String label, String requested, String evidence,
                                                  int baseWeight, ScoreComponent component) {
        return new CriterionDraft(
                criterion,
                label,
                requested,
                evidence,
                baseWeight,
                component.normalizedScore(),
                statusFor(component.normalizedScore()),
                component.policy()
        );
    }

    private ScoreComponent dynamicComponent(ScoreComponent original, ScoreResult score, String criterion) {
        return rebuildComponent(original, score, criterion);
    }

    private ScoreComponent rebuildComponent(ScoreComponent original, ScoreResult score, String criterion) {
        CriterionScore criterionScore = score.criteria().stream()
                .filter(item -> criterion.equals(item.criterion()))
                .findFirst()
                .orElse(null);
        if (criterionScore == null) {
            return original;
        }
        return new ScoreComponent(
                criterionScore.weight(),
                criterionScore.normalizedScore(),
                criterionScore.contribution(),
                original.policy()
        );
    }

    private ScoreComponent inactiveComponent(String policy) {
        return new ScoreComponent(0, 1.0, BigDecimal.ZERO.setScale(4, RoundingMode.HALF_UP), policy);
    }

    private ScoreComponent component(int weight, double normalizedScore, String policy) {
        double clamped = clamp(normalizedScore);
        BigDecimal weighted = BigDecimal.valueOf(clamped)
                .multiply(BigDecimal.valueOf(weight))
                .setScale(4, RoundingMode.HALF_UP);
        return new ScoreComponent(weight, round(clamped), weighted, policy);
    }

    private MatchExplanation buildExplanation(
            TutorMatchingRequest request,
            ScoringContext context,
            TutorCandidate candidate,
            SubjectCapability capability,
            List<CriterionScore> criteria
    ) {
        Map<String, CriterionScore> byCriterion = criteria.stream()
                .collect(java.util.stream.Collectors.toMap(
                        CriterionScore::criterion,
                        criterion -> criterion,
                        (first, ignored) -> first,
                        LinkedHashMap::new
                ));
        List<String> matches = new ArrayList<>();
        List<String> mismatches = new ArrayList<>();

        String levelName = capability.levels() == null ? null : capability.levels().stream()
                .filter(level -> request.levelId().equals(level.levelId()))
                .map(level -> level.levelName())
                .findFirst()
                .orElse(null);
        matches.add("Đã được duyệt dạy " + joinedSubjectLevel(capability.subjectName(), levelName) + ".");

        Set<String> profileTerms = profileEvidenceTerms(candidate, capability);
        List<String> matchedTopics = context.weakTopics().stream()
                .filter(topic -> topicSegments(topic).stream().allMatch(segment -> phraseSupported(segment, profileTerms)))
                .filter(topic -> !negativeOnlyTopicEvidence(List.of(topic), capability.description(), candidate.bio()))
                .toList();
        List<String> matchedPreferences = supportedPhrases(context.tutorPreferences(), profileTerms);
        List<String> limitedTopics = context.weakTopics().stream()
                .filter(topic -> !matchedTopics.contains(topic) && negativeTopicMention(topic,
                        capability.description(), candidate.bio()))
                .toList();
        if (!limitedTopics.isEmpty()) {
            mismatches.add("Hồ sơ nêu hạn chế hoặc chưa đủ bằng chứng về " + quotedList(limitedTopics, 2) + ".");
        }
        if (!matchedTopics.isEmpty()) {
            matches.add("Hồ sơ giảng dạy nhấn mạnh " + quotedList(matchedTopics, 2) + ".");
        } else if (!matchedPreferences.isEmpty()) {
            matches.add("Phương pháp giảng dạy có nội dung phù hợp với mong muốn "
                    + quotedList(matchedPreferences, 2) + ".");
        } else if (isPositive(byCriterion.get("specialty")) && learningGoalSupported(context.learningGoal(), profileTerms)) {
            matches.add("Mô tả hồ sơ có nội dung trực tiếp liên quan đến mục tiêu học tập đã nêu.");
        }

        CriterionScore schedule = byCriterion.get("schedule");
        List<Integer> matchingDays = matchingScheduleDays(request.preferredSchedules(), candidate.availability());
        int requestedDayCount = safeList(request.preferredSchedules()).stream()
                .map(PreferredScheduleRequest::dayOfWeek)
                .filter(java.util.Objects::nonNull)
                .collect(java.util.stream.Collectors.toCollection(LinkedHashSet::new))
                .size();
        boolean allRequestedDaysMatch = requestedDayCount > 0 && matchingDays.size() == requestedDayCount;
        if (schedule != null && !matchingDays.isEmpty()
                && (schedule.normalizedScore() >= 0.85 || allRequestedDaysMatch)) {
            matches.add("Lịch rảnh trùng " + matchingDays.stream().map(this::dayLabel)
                    .collect(java.util.stream.Collectors.joining(", ")) + " với lịch bạn mong muốn.");
        }

        CriterionScore experience = byCriterion.get("experience");
        if (experience != null && experience.normalizedScore() >= 0.85 && capability.experienceYears() != null) {
            matches.add("Có " + capability.experienceYears() + " năm kinh nghiệm theo hồ sơ đã duyệt.");
        }

        addSecondaryPositive(matches, byCriterion.get("location"), "Phù hợp khu vực dạy trực tiếp bạn đã chọn.");
        if (matches.size() < 4 && request.teachingMode() != null) {
            matches.add(request.teachingMode() == TeachingMode.ONLINE
                    ? "Có hỗ trợ học online theo đúng hình thức bạn chọn."
                    : "Có hỗ trợ học trực tiếp theo đúng hình thức bạn chọn.");
        }
        addSecondaryPositive(matches, byCriterion.get("budget"), "Mức nhận dạy nằm trong khoảng ngân sách bạn đã nêu.");
        addSecondaryPositive(matches, byCriterion.get("ratingConfidence"), ratingReason(candidate));

        if (schedule != null && schedule.normalizedScore() < 0.85) {
            if (matchingDays.isEmpty()) {
                mismatches.add("Lịch rảnh chưa trùng với các ngày bạn đã chọn.");
            } else if (allRequestedDaysMatch) {
                mismatches.add("Các ngày đều trùng, nhưng chưa có khung giờ cụ thể để kiểm tra chính xác.");
            } else {
                mismatches.add("Lịch chỉ trùng một phần vào " + matchingDays.stream().map(this::dayLabel)
                        .collect(java.util.stream.Collectors.joining(", ")) + ".");
            }
        }
        CriterionScore specialty = byCriterion.get("specialty");
        if (specialty != null && specialty.normalizedScore() < 0.85 && !context.weakTopics().isEmpty()) {
            List<String> unsupportedTopics = context.weakTopics().stream()
                    .filter(topic -> !matchedTopics.contains(topic))
                    .toList();
            if (!unsupportedTopics.isEmpty()) {
                mismatches.add("Hồ sơ chưa nêu rõ " + quotedList(unsupportedTopics, 2) + ".");
            }
        }
        if (experience != null && experience.normalizedScore() < 0.85) {
            mismatches.add(capability.experienceYears() == null
                    ? "Hồ sơ chưa công bố số năm kinh nghiệm."
                    : "Có " + capability.experienceYears() + " năm kinh nghiệm, thấp hơn mức ưu tiên của bạn hoặc một số gia sư khác.");
        }
        addSecondaryMismatch(mismatches, byCriterion.get("budget"), "Học phí chưa khớp hoàn toàn với ngân sách đã nêu.");
        addSecondaryMismatch(mismatches, byCriterion.get("location"), "Khu vực dạy trực tiếp chưa khớp hoàn toàn.");
        addSecondaryMismatch(mismatches, byCriterion.get("ratingConfidence"), "Dữ liệu đánh giá hiện còn hạn chế.");

        return new MatchExplanation(distinctLimited(matches, 4), distinctLimited(mismatches, 2));
    }

    private Set<String> profileEvidenceTerms(TutorCandidate candidate, SubjectCapability capability) {
        return new LinkedHashSet<>(significantTerms(String.join(" ",
                affirmativeClauses(capability.description()),
                nullToEmpty(capability.subjectName()),
                nullToEmpty(capability.categoryName()),
                affirmativeClauses(candidate.bio())
        )));
    }

    private boolean negativeOnlyTopicEvidence(List<String> topics, String description, String bio) {
        if (topics == null || topics.isEmpty()) return false;
        Set<String> positiveTerms = new LinkedHashSet<>(significantTerms(
                affirmativeClauses(description) + " " + affirmativeClauses(bio)));
        return topics.stream().flatMap(topic -> topicSegments(topic).stream())
                .anyMatch(segment -> !phraseSupported(segment, positiveTerms)
                        && negativeTopicMention(segment, description, bio));
    }

    private boolean negativeTopicMention(String topic, String description, String bio) {
        for (String segment : topicSegments(topic)) {
            for (String clause : evidenceClauses(nullToEmpty(description) + ". " + nullToEmpty(bio))) {
                if (isLimitationClause(clause)
                        && phraseSupported(segment, new LinkedHashSet<>(significantTerms(clause)))) return true;
            }
        }
        return false;
    }

    private List<String> topicSegments(String topic) {
        if (!StringUtils.hasText(topic)) return List.of();
        return java.util.Arrays.stream(topic.split("(?iu)\\s+(?:và|va|and)\\s+|[,;/]+"))
                .map(String::trim).filter(StringUtils::hasText).toList();
    }

    private String affirmativeClauses(String text) {
        return evidenceClauses(text).stream()
                .filter(clause -> !isLimitationClause(clause))
                .collect(java.util.stream.Collectors.joining(" "));
    }

    private List<String> evidenceClauses(String text) {
        if (!StringUtils.hasText(text)) return List.of();
        return java.util.Arrays.stream(text.split("(?iu)[.!?;,\\r\\n]+|\\bnhưng\\b|\\btuy nhiên\\b"))
                .map(String::trim).filter(StringUtils::hasText).toList();
    }

    private boolean isLimitationClause(String clause) {
        String normalized = normalize(clause);
        return normalized.matches(".*\\b(?:chua co|khong co|khong chuyen|khong day|thieu bang chung|"
                + "thieu kinh nghiem|han che|chua tu tin)\\b.*");
    }

    private List<String> supportedPhrases(List<String> phrases, Set<String> profileTerms) {
        return safeList(phrases).stream()
                .filter(StringUtils::hasText)
                .filter(phrase -> phraseSupported(phrase, profileTerms))
                .distinct()
                .toList();
    }

    private boolean phraseSupported(String phrase, Set<String> profileTerms) {
        List<String> terms = significantTerms(phrase);
        if (terms.isEmpty()) {
            return false;
        }
        long matched = terms.stream().filter(profileTerms::contains).count();
        return matched >= Math.max(1, (int) Math.ceil(terms.size() * 0.5));
    }

    private boolean learningGoalSupported(String learningGoal, Set<String> profileTerms) {
        List<String> terms = significantTerms(learningGoal);
        if (terms.isEmpty()) {
            return false;
        }
        return terms.stream().filter(profileTerms::contains).count() >= Math.max(2, (int) Math.ceil(terms.size() * 0.25));
    }

    private List<Integer> matchingScheduleDays(List<PreferredScheduleRequest> requested, List<AvailabilitySlot> available) {
        LinkedHashSet<Integer> days = new LinkedHashSet<>();
        for (PreferredScheduleRequest requestSlot : safeList(requested)) {
            if (safeList(available).stream().anyMatch(slot -> scheduleSlotScore(requestSlot, slot) > 0.0)) {
                days.add(requestSlot.dayOfWeek());
            }
        }
        return List.copyOf(days);
    }

    private String dayLabel(Integer day) {
        return Integer.valueOf(8).equals(day) ? "Chủ nhật" : "Thứ " + day;
    }

    private String joinedSubjectLevel(String subject, String level) {
        return List.of(nullToEmpty(subject), nullToEmpty(level)).stream()
                .filter(StringUtils::hasText)
                .collect(java.util.stream.Collectors.joining(" - "));
    }

    private String quotedList(List<String> values, int limit) {
        return values.stream().limit(limit).map(value -> "“" + value + "”")
                .collect(java.util.stream.Collectors.joining(", "));
    }

    private boolean isPositive(CriterionScore criterion) {
        return criterion != null && criterion.normalizedScore() >= 0.60;
    }

    private void addSecondaryPositive(List<String> reasons, CriterionScore criterion, String reason) {
        if (reasons.size() < 4 && criterion != null && criterion.normalizedScore() >= 0.85 && StringUtils.hasText(reason)) {
            reasons.add(reason);
        }
    }

    private void addSecondaryMismatch(List<String> reasons, CriterionScore criterion, String reason) {
        if (reasons.size() < 2 && criterion != null && criterion.normalizedScore() < 0.85) {
            reasons.add(reason);
        }
    }

    private String ratingReason(TutorCandidate candidate) {
        return safeReviewCount(candidate.reviewCount()) > 0
                ? "Đạt " + safeRating(candidate.averageRating()) + "/5 từ " + safeReviewCount(candidate.reviewCount()) + " đánh giá."
                : null;
    }

    private List<String> distinctLimited(List<String> reasons, int limit) {
        return reasons.stream().filter(StringUtils::hasText).distinct().limit(limit).toList();
    }

    private String statusFor(double score) {
        if (score >= 0.85) {
            return "MATCH";
        }
        if (score >= 0.60) {
            return "PARTIAL";
        }
        if (score >= 0.45) {
            return "UNKNOWN";
        }
        return "MISMATCH";
    }

    private ScoringContext scoringContext(TutorMatchingRequest request) {
        String semanticText = String.join(" ",
                nullToEmpty(request.learningGoal()),
                String.join(" ", safeList(request.weakTopics())),
                String.join(" ", safeList(request.tutorPreferences()))
        ).trim();
        String allText = normalize(semanticText);
        Integer minExperience = null;
        Matcher matcher = MIN_EXPERIENCE_PATTERN.matcher(allText);
        if (matcher.find()) {
            minExperience = Integer.valueOf(matcher.group(1));
        }
        boolean experienceDeprioritized = allText.contains("hon la so nam kinh nghiem")
                || allText.contains("khong uu tien kinh nghiem")
                || allText.contains("khong quan trong so nam kinh nghiem");
        boolean qualitativeExperience = allText.matches(".*(?:nhieu|that nhieu|lau nam|day dan).*kinh nghiem.*")
                || allText.matches(".*kinh nghiem.*(?:nhieu|lau nam|day dan).*")
                || allText.matches(".*uu tien.*kinh nghiem.*");
        boolean experienceRequested = !experienceDeprioritized
                && (minExperience != null || qualitativeExperience);
        boolean ratingRequested = allText.contains("danh gia")
                || allText.contains("review")
                || allText.contains("uy tin")
                || allText.contains("sao");
        boolean hasSpecialtyContext = !significantTerms(semanticText).isEmpty();
        return new ScoringContext(
                semanticText,
                hasSpecialtyContext,
                trimToNull(request.learningGoal()),
                cleanTextList(request.weakTopics()),
                cleanTextList(request.tutorPreferences()),
                minExperience,
                experienceRequested,
                ratingRequested
        );
    }

    private boolean hasBudget(TutorMatchingRequest request) {
        return request.budgetMin() != null || request.budgetMax() != null;
    }

    private boolean hasSchedules(TutorMatchingRequest request) {
        return request.preferredSchedules() != null && !request.preferredSchedules().isEmpty();
    }

    private String subjectLevelRequested(TutorMatchingRequest request, SubjectCapability capability) {
        String level = capability.levels() == null ? null : capability.levels().stream()
                .filter(item -> request.levelId().equals(item.levelId()))
                .map(item -> item.levelName())
                .findFirst()
                .orElse(null);
        return List.of(nullToEmpty(capability.subjectName()), nullToEmpty(level)).stream()
                .filter(StringUtils::hasText)
                .reduce((left, right) -> left + " - " + right)
                .orElse("Môn và cấp độ đã chọn");
    }

    private String scheduleRequested(List<PreferredScheduleRequest> schedules) {
        return safeList(schedules).stream()
                .map(slot -> {
                    if (StringUtils.hasText(slot.startTime()) && StringUtils.hasText(slot.endTime())) {
                        return "Thứ " + slot.dayOfWeek() + " " + slot.startTime() + "-" + slot.endTime();
                    }
                    return "Thứ " + slot.dayOfWeek()
                            + (slot.timeOfDayHint() == null ? "" : " " + timeOfDayLabel(slot.timeOfDayHint()));
                })
                .reduce((left, right) -> left + "; " + right)
                .orElse("Lịch học đã nêu");
    }

    private String timeOfDayLabel(TimeOfDayHint hint) {
        return switch (hint) {
            case MORNING -> "buổi sáng";
            case AFTERNOON -> "buổi chiều";
            case EVENING -> "buổi tối";
            case NIGHT -> "ban đêm";
        };
    }

    private int percentage(BigDecimal score) {
        return Math.max(0, Math.min(100, score.setScale(0, RoundingMode.HALF_UP).intValue()));
    }

    private String scheduleEvidence(ScoreComponent schedule, List<AvailabilitySlot> availability) {
        int count = availability == null ? 0 : availability.size();
        if (schedule.normalizedScore() >= 0.95) {
            return "Có lịch rảnh bao phủ khung giờ đã nêu.";
        }
        if (schedule.normalizedScore() > 0.0) {
            return "Có " + count + " khung giờ rảnh, trùng một phần với yêu cầu.";
        }
        return "Có " + count + " khung giờ rảnh nhưng chưa trùng yêu cầu.";
    }

    private String budgetRequested(BigDecimal budgetMin, BigDecimal budgetMax) {
        if (budgetMin != null && budgetMax == null) {
            return "Từ " + money(budgetMin) + "/buổi";
        }
        if (budgetMin != null && budgetMax != null) {
            return budgetMin.compareTo(budgetMax) == 0
                    ? "Đúng " + money(budgetMin) + "/buổi"
                    : money(budgetMin) + " - " + money(budgetMax) + "/buổi";
        }
        return budgetMax == null ? "Ngân sách đã nêu" : "Tối đa " + money(budgetMax) + "/buổi";
    }

    private String budgetEvidence(SubjectCapability capability) {
        if (capability.tuitionMin() == null && capability.tuitionMax() == null) {
            return "Gia sư chưa công bố học phí.";
        }
        if (capability.tuitionMin() != null && capability.tuitionMax() != null) {
            return money(capability.tuitionMin()) + " - " + money(capability.tuitionMax()) + "/buổi";
        }
        BigDecimal value = capability.tuitionMin() == null ? capability.tuitionMax() : capability.tuitionMin();
        return money(value) + "/buổi";
    }

    private String locationRequested(TutorMatchingRequest request) {
        return StringUtils.hasText(request.communeCode())
                ? request.provinceCode() + " / " + request.communeCode()
                : request.provinceCode();
    }

    private String locationEvidence(TutorCandidate candidate) {
        if (candidate.location() == null) {
            return "Gia sư chưa công bố khu vực.";
        }
        return List.of(nullToEmpty(candidate.location().communeName()), nullToEmpty(candidate.location().provinceName())).stream()
                .filter(StringUtils::hasText)
                .reduce((left, right) -> left + ", " + right)
                .orElse(nullToEmpty(candidate.location().provinceCode()));
    }

    private String ratingEvidence(TutorCandidate candidate) {
        return safeRating(candidate.averageRating()) + "/5 từ " + safeReviewCount(candidate.reviewCount()) + " đánh giá";
    }

    private String lexicalEvidence(double lexicalScore) {
        if (lexicalScore >= 0.85) {
            return "Mô tả hồ sơ có nhiều nội dung phù hợp với mục tiêu học tập.";
        }
        if (lexicalScore >= 0.60) {
            return "Mô tả hồ sơ có một phần nội dung gần với mục tiêu học tập.";
        }
        return "Chưa thấy nhiều bằng chứng trực tiếp trong mô tả hồ sơ.";
    }

    private MatchedSubject toMatchedSubject(Long requestedLevelId, SubjectCapability capability) {
        return new MatchedSubject(
                capability.registrationId(),
                capability.subjectId(),
                capability.subjectName(),
                requestedLevelId,
                capability.levels().stream()
                        .filter(level -> requestedLevelId.equals(level.levelId()))
                        .map(level -> level.levelName())
                        .findFirst()
                        .orElse(null),
                capability.categoryId(),
                capability.categoryName(),
                capability.experienceYears(),
                capability.tuitionMin(),
                capability.tuitionMax(),
                capability.description()
        );
    }

    private TutorMatchingRequest normalize(TutorMatchingRequest request) {
        return new TutorMatchingRequest(
                request.subjectId(),
                request.levelId(),
                request.teachingMode(),
                request.budgetMin(),
                request.budgetMax(),
                trimToNull(request.provinceCode()),
                trimToNull(request.communeCode()),
                request.preferredSchedules() == null ? List.of() : request.preferredSchedules(),
                trimToNull(request.learningGoal()),
                cleanTextList(request.weakTopics()),
                cleanTextList(request.tutorPreferences()),
                request.scheduleConstraintMode() == null ? ConstraintMode.SOFT : request.scheduleConstraintMode(),
                request.budgetConstraintMode() == null ? ConstraintMode.SOFT : request.budgetConstraintMode()
        );
    }

    private Comparator<ScoredTutorMatch> resultComparator() {
        return Comparator
                .comparing(ScoredTutorMatch::hybridScore, Comparator.reverseOrder())
                .thenComparing(ScoredTutorMatch::structuredScore, Comparator.reverseOrder())
                .thenComparing(scored -> scored.semanticSignal() == null ? -1.0 : scored.semanticSignal(), Comparator.reverseOrder())
                .thenComparing(scored -> scored.result().averageRating() == null ? 0.0 : scored.result().averageRating(), Comparator.reverseOrder())
                .thenComparing(scored -> scored.result().reviewCount() == null ? 0L : scored.result().reviewCount(), Comparator.reverseOrder())
                .thenComparing(scored -> scored.result().tutorId(), Comparator.nullsLast(Long::compareTo));
    }

    private boolean rangesOverlap(BigDecimal leftMin, BigDecimal leftMax, BigDecimal rightMin, BigDecimal rightMax) {
        return leftMax.compareTo(rightMin) >= 0 && rightMax.compareTo(leftMin) >= 0;
    }

    private LocalTime parseTime(String value) {
        try {
            return StringUtils.hasText(value) ? LocalTime.parse(value.trim()) : null;
        } catch (RuntimeException exception) {
            return null;
        }
    }

    private String trimToNull(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }

    private List<String> cleanTextList(List<String> values) {
        if (values == null || values.isEmpty()) {
            return List.of();
        }
        return values.stream()
                .filter(StringUtils::hasText)
                .map(String::trim)
                .distinct()
                .toList();
    }

    private <T> List<T> safeList(Iterable<T> values) {
        if (values == null) {
            return List.of();
        }
        ArrayList<T> copy = new ArrayList<>();
        values.forEach(copy::add);
        return List.copyOf(copy);
    }

    private Double safeRating(Double value) {
        return value == null ? 0.0 : value;
    }

    private Long safeReviewCount(Long value) {
        return value == null ? 0L : value;
    }

    private double clamp(double value) {
        return Math.max(0.0, Math.min(1.0, value));
    }

    private double round(double value) {
        return BigDecimal.valueOf(value).setScale(4, RoundingMode.HALF_UP).doubleValue();
    }

    private String nullToEmpty(String value) {
        return value == null ? "" : value;
    }

    private String normalize(String value) {
        if (value == null) {
            return "";
        }
        String noAccent = Normalizer.normalize(value, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "");
        return noAccent.toLowerCase(Locale.ROOT)
                .replace("đ", "d")
                .replace("Đ", "d")
                .trim();
    }

    private String money(BigDecimal value) {
        if (value == null) {
            return "";
        }
        return value.setScale(0, RoundingMode.HALF_UP).toPlainString() + "đ";
    }

    private record ScoredTutorMatch(
            TutorMatchResult result,
            BigDecimal structuredScore,
            BigDecimal hybridScore,
            Double semanticSignal,
            BigDecimal semanticBoost,
            TutorCandidate candidate,
            SubjectCapability capability
    ) {
    }

    private record SemanticCandidateRank(SemanticTutorCandidate candidate, double normalizedSignal) {
    }

    private record ScoringContext(
            String semanticText,
            boolean hasSemanticContext,
            String learningGoal,
            List<String> weakTopics,
            List<String> tutorPreferences,
            Integer minExperienceYears,
            boolean experienceRequested,
            boolean ratingRequested
    ) {
    }

    private record SpecialtyTermGroup(String text, int weight) {
    }

    private record MatchExplanation(List<String> matchingReasons, List<String> mismatchReasons) {
    }

    private record HardFilterDecision(
            TutorCandidate candidate,
            boolean accepted,
            boolean scheduleExcluded,
            boolean budgetExcluded
    ) {
    }

    private record CriterionDraft(
            String criterion,
            String label,
            String requested,
            String evidence,
            int baseWeight,
            double normalizedScore,
            String status,
            String policy
    ) {
    }

    private record SpecialtyDraft(
            String requested,
            String evidence,
            double normalizedScore,
            String status,
            String policy,
            Double normalizedSignal
    ) {
        private CriterionDraft toCriterion(int weight) {
            return new CriterionDraft(
                    "specialty",
                    "Mục tiêu và chủ đề cần cải thiện",
                    requested,
                    evidence,
                    weight,
                    normalizedScore,
                    status,
                    policy
            );
        }

        private static SpecialtyDraft inactive() {
            return new SpecialtyDraft(null, null, 1.0, "MATCH", "", null);
        }
    }

    private record ScoreResult(
            BigDecimal rawScore,
            int matchPercentage,
            Map<String, Integer> weights,
            List<CriterionScore> criteria,
            BigDecimal totalWeight
    ) {
    }
}
