package iuh.fit.ai_service.service;

import iuh.fit.ai_service.dto.RequirementAnalysisDtos.AnalyzeRequirementRequest;
import iuh.fit.ai_service.dto.RequirementAnalysisDtos.AnalyzeRequirementResponse;
import iuh.fit.ai_service.dto.RequirementAnalysisDtos.Budget;
import iuh.fit.ai_service.dto.RequirementAnalysisDtos.ConstraintMode;
import iuh.fit.ai_service.dto.RequirementAnalysisDtos.ExtractedRequirement;
import iuh.fit.ai_service.dto.RequirementAnalysisDtos.ExtractionStatus;
import iuh.fit.ai_service.dto.RequirementAnalysisDtos.GeminiRequirementExtraction;
import iuh.fit.ai_service.dto.RequirementAnalysisDtos.PreferredSchedule;
import iuh.fit.ai_service.dto.TutorMatchingDtos.TeachingMode;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.time.LocalTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class NaturalLanguageRequirementAnalyzer {
    private static final int MAX_TEXT_LENGTH = 400;
    private static final int MAX_LIST_ITEM_LENGTH = 120;
    private static final int MAX_LIST_ITEMS = 12;
    private static final BigDecimal MAX_REASONABLE_BUDGET = BigDecimal.valueOf(10_000_000);
    private static final Pattern EXPLICIT_TIME_RANGE = Pattern.compile(
            "(?iu)(?<!\\d)(\\d{1,2})(?:(:|h)\\s*(\\d{1,2})?)?\\s*(giờ)?\\s*(sáng|chiều|tối)?\\s*"
                    + "(?:-|–|—|đến|tới)\\s*"
                    + "(\\d{1,2})(?:(:|h)\\s*(\\d{1,2})?)?\\s*(giờ)?\\s*(sáng|chiều|tối)?"
    );
    private static final Pattern TOEIC_TARGET_SCORE = Pattern.compile(
            "(?iu)(?:toeic\\s*|(?:mục\\s*tiêu|đạt|band)\\s*)(\\d{3})\\s*\\+?"
    );
    private static final Pattern EXPLICIT_BUDGET_MAX = Pattern.compile(
            "(?:ngan sach|hoc phi)\\s*(?:toi da|khong qua|khong vuot qua)\\s*(\\d[\\d.,]*)\\s*(nghin|k|trieu)?"
    );
    private static final Pattern EXPLICIT_BUDGET_MIN = Pattern.compile(
            "(?:ngan sach|hoc phi)\\s*(?:toi thieu|it nhat)\\s*(\\d[\\d.,]*)\\s*(nghin|k|trieu)?"
    );
    private static final Pattern ONLINE_INTENT = Pattern.compile("\\b(?:online|truc tuyen|qua mang|hoc tu xa)\\b");
    private static final Pattern OFFLINE_INTENT = Pattern.compile("\\b(?:offline|truc tiep|tai nha|den nha|gap mat)\\b");
    private static final Pattern HARD_SCHEDULE = Pattern.compile(
            "\\b(?:chi hoc duoc|chi ranh|chi co the hoc|bat buoc hoc|bat buoc.*lich|khong the hoc ngay khac)\\b"
    );
    private static final Pattern SOFT_SCHEDULE = Pattern.compile(
            "\\b(?:uu tien hoc|uu tien lich|mong muon hoc|mong muon lich|neu duoc.*hoc|linh hoat.*lich|linh hoat lich hoc)\\b"
    );

    private final RequirementExtractionClient extractionClient;

    public NaturalLanguageRequirementAnalyzer(RequirementExtractionClient extractionClient) {
        this.extractionClient = extractionClient;
    }

    public AnalyzeRequirementResponse analyze(AnalyzeRequirementRequest request) {
        String message = request.message().trim();
        GeminiRequirementExtraction extraction = extractionClient.extractRequirement(message);
        if (extraction == null || !Boolean.TRUE.equals(extraction.tutorSearchRelevant())) {
            return new AnalyzeRequirementResponse(
                    ExtractionStatus.INVALID,
                    emptyRequirement(),
                    List.of(),
                    cleanList(extraction == null ? null : extraction.ambiguousFields())
            );
        }

        ExtractedRequirement requirement = normalizeRequirement(extraction, message);
        List<String> missing = missingRequiredFields(requirement);
        ExtractionStatus status = missing.isEmpty() ? ExtractionStatus.EXTRACTED : ExtractionStatus.NEEDS_CLARIFICATION;
        return new AnalyzeRequirementResponse(
                status,
                requirement,
                missing,
                cleanList(extraction.ambiguousFields())
        );
    }

    private ExtractedRequirement normalizeRequirement(GeminiRequirementExtraction extraction, String sourceMessage) {
        return new ExtractedRequirement(
                trimToNull(extraction.subjectHint()),
                normalizeLevelHint(extraction, sourceMessage),
                normalizeTeachingMode(sourceMessage),
                normalizeBudget(extraction.budget(), sourceMessage),
                enrichExplicitTimeRange(normalizeSchedules(extraction.preferredSchedules()), sourceMessage),
                trimToNull(extraction.learningGoal()),
                cleanList(extraction.weakTopics()),
                cleanList(extraction.tutorPreferences()),
                trimToNull(extraction.locationHint()),
                normalizeScheduleMode(sourceMessage),
                normalizeBudgetMode(extraction.budgetConstraintMode(), sourceMessage)
        );
    }

    private ConstraintMode normalizeScheduleMode(String sourceMessage) {
        String source = normalizeText(sourceMessage == null ? "" : sourceMessage);
        boolean hard = HARD_SCHEDULE.matcher(source).find();
        boolean soft = SOFT_SCHEDULE.matcher(source).find();
        if (hard && !soft) return ConstraintMode.HARD;
        if (soft) return ConstraintMode.SOFT;
        return ConstraintMode.SOFT;
    }

    private TeachingMode normalizeTeachingMode(String sourceMessage) {
        String source = normalizeText(sourceMessage == null ? "" : sourceMessage).replace('đ', 'd');
        boolean online = ONLINE_INTENT.matcher(source).find();
        boolean offline = OFFLINE_INTENT.matcher(source).find();
        if (online == offline) return null;
        return online ? TeachingMode.ONLINE : TeachingMode.OFFLINE;
    }

    private ConstraintMode normalizeBudgetMode(ConstraintMode extracted, String sourceMessage) {
        if (extracted != null) return extracted;
        String source = normalizeText(sourceMessage == null ? "" : sourceMessage);
        if (source.matches(".*(?:ngan sach|hoc phi).*(?:toi da|khong qua|bat buoc).*")) return ConstraintMode.HARD;
        if (source.matches(".*(?:toi da|khong qua).*(?:ngan sach|hoc phi).*")) return ConstraintMode.HARD;
        return ConstraintMode.SOFT;
    }

    private String normalizeLevelHint(GeminiRequirementExtraction extraction, String sourceMessage) {
        String extracted = trimToNull(extraction.levelHint());
        if (extracted != null) {
            return extracted;
        }
        String subject = trimToNull(extraction.subjectHint());
        if (subject == null || !normalizeText(subject).contains("toeic") || !StringUtils.hasText(sourceMessage)) {
            return null;
        }
        Matcher matcher = TOEIC_TARGET_SCORE.matcher(sourceMessage);
        while (matcher.find()) {
            int score;
            try {
                score = Integer.parseInt(matcher.group(1));
            } catch (NumberFormatException ignored) {
                continue;
            }
            if (score >= 100 && score <= 990) {
                return score + "+";
            }
        }
        return null;
    }

    private String normalizeText(String value) {
        return java.text.Normalizer.normalize(value, java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "")
                .toLowerCase(java.util.Locale.ROOT)
                .replace('đ', 'd');
    }

    private List<PreferredSchedule> enrichExplicitTimeRange(List<PreferredSchedule> schedules, String sourceMessage) {
        if (schedules.isEmpty() || !StringUtils.hasText(sourceMessage)) {
            return schedules;
        }
        List<TimeRange> ranges = explicitTimeRanges(sourceMessage);
        if (ranges.size() != 1) {
            return schedules;
        }
        TimeRange range = ranges.getFirst();
        return schedules.stream()
                .map(schedule -> schedule.startTime() == null && schedule.endTime() == null
                        ? new PreferredSchedule(schedule.dayOfWeek(), range.start(), range.end(), schedule.timeOfDayHint())
                        : schedule)
                .toList();
    }

    private List<TimeRange> explicitTimeRanges(String sourceMessage) {
        Set<TimeRange> ranges = new LinkedHashSet<>();
        Matcher matcher = EXPLICIT_TIME_RANGE.matcher(sourceMessage);
        while (matcher.find()) {
            boolean hasExplicitTimeMarker = matcher.group(2) != null || matcher.group(4) != null
                    || matcher.group(7) != null || matcher.group(9) != null;
            if (!hasExplicitTimeMarker) {
                continue;
            }
            LocalTime start = parseVietnameseTime(matcher.group(1), matcher.group(3), matcher.group(5), matcher.group(10));
            LocalTime end = parseVietnameseTime(matcher.group(6), matcher.group(8), matcher.group(10), matcher.group(5));
            if (start != null && end != null && start.isBefore(end)) {
                ranges.add(new TimeRange(start.toString(), end.toString()));
            }
        }
        return List.copyOf(ranges);
    }

    private LocalTime parseVietnameseTime(String hourText, String minuteText, String ownPeriod, String sharedPeriod) {
        try {
            int hour = Integer.parseInt(hourText);
            int minute = minuteText == null ? 0 : Integer.parseInt(minuteText);
            String period = ownPeriod == null ? sharedPeriod : ownPeriod;
            if (period != null && (period.equalsIgnoreCase("chiều") || period.equalsIgnoreCase("tối")) && hour < 12) {
                hour += 12;
            } else if (period != null && period.equalsIgnoreCase("sáng") && hour == 12) {
                hour = 0;
            }
            return LocalTime.of(hour, minute);
        } catch (RuntimeException ignored) {
            return null;
        }
    }

    private Budget normalizeBudget(Budget budget, String sourceMessage) {
        BigDecimal min = budget == null ? null : validMoney(budget.min());
        BigDecimal max = budget == null ? null : validMoney(budget.max());
        BigDecimal target = budget == null ? null : validMoney(budget.target());
        String normalizedSource = normalizeText(sourceMessage == null ? "" : sourceMessage).replace('đ', 'd');
        BigDecimal explicitMin = explicitBudgetBound(EXPLICIT_BUDGET_MIN, normalizedSource);
        BigDecimal explicitMax = explicitBudgetBound(EXPLICIT_BUDGET_MAX, normalizedSource);
        if (explicitMin != null || explicitMax != null) {
            min = explicitMin;
            max = explicitMax;
        }
        if (min != null && max != null && min.compareTo(max) > 0) {
            BigDecimal swappedMin = max;
            max = min;
            min = swappedMin;
        }
        if (min == null && max == null && target == null) {
            return null;
        }

        return new Budget(
                min,
                max,
                target,
                "VND",
                "SESSION",
                budget != null && Boolean.TRUE.equals(budget.approximate())
        );
    }

    private BigDecimal explicitBudgetBound(Pattern pattern, String sourceMessage) {
        Matcher matcher = pattern.matcher(sourceMessage);
        if (!matcher.find()) return null;
        try {
            BigDecimal amount = new BigDecimal(matcher.group(1).replaceAll("[.,]", ""));
            String unit = matcher.group(2);
            if ("k".equals(unit) || "nghin".equals(unit)) amount = amount.multiply(BigDecimal.valueOf(1_000));
            if ("trieu".equals(unit)) amount = amount.multiply(BigDecimal.valueOf(1_000_000));
            return validMoney(amount);
        } catch (NumberFormatException ignored) {
            return null;
        }
    }

    private BigDecimal validMoney(BigDecimal value) {
        if (value == null || value.compareTo(BigDecimal.ZERO) < 0 || value.compareTo(MAX_REASONABLE_BUDGET) > 0) {
            return null;
        }
        return value.stripTrailingZeros();
    }

    private List<PreferredSchedule> normalizeSchedules(List<PreferredSchedule> schedules) {
        if (schedules == null || schedules.isEmpty()) {
            return List.of();
        }
        Set<String> seen = new LinkedHashSet<>();
        List<PreferredSchedule> normalized = new ArrayList<>();
        for (PreferredSchedule schedule : schedules) {
            if (schedule == null || normalized.size() >= MAX_LIST_ITEMS) {
                continue;
            }
            Integer dayOfWeek = validDayOfWeek(schedule.dayOfWeek());
            String startTime = validTime(schedule.startTime());
            String endTime = validTime(schedule.endTime());
            if ((startTime == null && endTime != null) || (startTime != null && endTime == null)) {
                startTime = null;
                endTime = null;
            }
            if (startTime != null && !LocalTime.parse(startTime).isBefore(LocalTime.parse(endTime))) {
                startTime = null;
                endTime = null;
            }
            if (dayOfWeek == null && startTime == null && endTime == null && schedule.timeOfDayHint() == null) {
                continue;
            }
            PreferredSchedule candidate = new PreferredSchedule(dayOfWeek, startTime, endTime, schedule.timeOfDayHint());
            String key = candidate.dayOfWeek() + "|" + candidate.startTime() + "|" + candidate.endTime() + "|" + candidate.timeOfDayHint();
            if (seen.add(key)) {
                normalized.add(candidate);
            }
        }
        return List.copyOf(normalized);
    }

    private Integer validDayOfWeek(Integer dayOfWeek) {
        return dayOfWeek != null && dayOfWeek >= 2 && dayOfWeek <= 8 ? dayOfWeek : null;
    }

    private String validTime(String value) {
        String trimmed = trimToNull(value);
        if (trimmed == null) {
            return null;
        }
        try {
            return LocalTime.parse(trimmed).toString();
        } catch (DateTimeParseException exception) {
            return null;
        }
    }

    private List<String> missingRequiredFields(ExtractedRequirement requirement) {
        List<String> missing = new ArrayList<>();
        if (!StringUtils.hasText(requirement.subjectHint())) {
            missing.add("subject");
        }
        if (!StringUtils.hasText(requirement.levelHint())) {
            missing.add("level");
        }
        if (requirement.teachingMode() == null) {
            missing.add("teachingMode");
        }
        return List.copyOf(missing);
    }

    private List<String> cleanList(List<String> values) {
        if (values == null || values.isEmpty()) {
            return List.of();
        }
        Set<String> cleaned = new LinkedHashSet<>();
        for (String value : values) {
            String trimmed = trimToNull(value);
            if (trimmed != null) {
                cleaned.add(limitLength(trimmed, MAX_LIST_ITEM_LENGTH));
            }
            if (cleaned.size() >= MAX_LIST_ITEMS) {
                break;
            }
        }
        return List.copyOf(cleaned);
    }

    private ExtractedRequirement emptyRequirement() {
        return new ExtractedRequirement(null, null, null, null, List.of(), null, List.of(), List.of(), null,
                ConstraintMode.SOFT, ConstraintMode.SOFT);
    }

    private String trimToNull(String value) {
        if (!StringUtils.hasText(value)) {
            return null;
        }
        return limitLength(value.trim(), MAX_TEXT_LENGTH);
    }

    private String limitLength(String value, int maxLength) {
        return value.length() <= maxLength ? value : value.substring(0, maxLength);
    }

    private record TimeRange(String start, String end) {
    }
}
