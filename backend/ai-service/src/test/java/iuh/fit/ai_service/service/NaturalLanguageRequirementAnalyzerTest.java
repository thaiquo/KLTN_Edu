package iuh.fit.ai_service.service;

import iuh.fit.ai_service.dto.RequirementAnalysisDtos.AnalyzeRequirementRequest;
import iuh.fit.ai_service.dto.RequirementAnalysisDtos.Budget;
import iuh.fit.ai_service.dto.RequirementAnalysisDtos.ConstraintMode;
import iuh.fit.ai_service.dto.RequirementAnalysisDtos.ExtractionStatus;
import iuh.fit.ai_service.dto.RequirementAnalysisDtos.GeminiRequirementExtraction;
import iuh.fit.ai_service.dto.RequirementAnalysisDtos.PreferredSchedule;
import iuh.fit.ai_service.dto.RequirementAnalysisDtos.TimeOfDayHint;
import iuh.fit.ai_service.dto.TutorMatchingDtos.TeachingMode;
import iuh.fit.ai_service.service.GeminiService.GeminiUnavailableException;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class NaturalLanguageRequirementAnalyzerTest {
    @Test
    void completeVietnameseRequirementIsExtracted() {
        var response = analyzer(completeExtraction()).analyze(request());

        assertThat(response.status()).isEqualTo(ExtractionStatus.EXTRACTED);
        assertThat(response.requirement().subjectHint()).isEqualTo("Toán");
        assertThat(response.requirement().levelHint()).isEqualTo("Lớp 12");
        assertThat(response.requirement().teachingMode()).isEqualTo(TeachingMode.ONLINE);
        assertThat(response.requirement().budget().target()).isEqualByComparingTo("250000");
        assertThat(response.requirement().preferredSchedules()).hasSize(2);
        assertThat(response.requirement().learningGoal()).isNotBlank();
        assertThat(response.requirement().scheduleConstraintMode()).isEqualTo(ConstraintMode.SOFT);
        assertThat(response.requirement().budgetConstraintMode()).isEqualTo(ConstraintMode.SOFT);
    }

    @Test
    void explicitMandatoryLanguageRecoversHardModesWhenExtractorOmitsThem() {
        var response = analyzer(completeExtraction()).analyze(new AnalyzeRequirementRequest(
                "Em chi co the hoc thu 2 tu 19:00 den 21:00, ngan sach toi da 200000, Toan lop 12 online."));

        assertThat(response.requirement().scheduleConstraintMode()).isEqualTo(ConstraintMode.HARD);
        assertThat(response.requirement().budgetConstraintMode()).isEqualTo(ConstraintMode.HARD);
    }

    @Test
    void missingLevelNeedsClarification() {
        var extraction = completeExtraction(null, null, null, null, null).withLevel(null);

        var response = analyzer(extraction).analyze(request());

        assertThat(response.status()).isEqualTo(ExtractionStatus.NEEDS_CLARIFICATION);
        assertThat(response.missingRequiredFields()).containsExactly("level");
    }

    @Test
    void missingTeachingModeNeedsClarification() {
        var response = analyzer(completeExtraction().withTeachingMode(null)).analyze(
                new AnalyzeRequirementRequest("Em học lớp 12, mất gốc Toán và cần gia sư."));

        assertThat(response.status()).isEqualTo(ExtractionStatus.NEEDS_CLARIFICATION);
        assertThat(response.missingRequiredFields()).containsExactly("teachingMode");
    }

    @Test
    void inferredTeachingModeIsDiscardedWhenStudentDidNotStateIt() {
        var response = analyzer(completeExtraction().withTeachingMode(TeachingMode.OFFLINE))
                .analyze(new AnalyzeRequirementRequest("Tìm gia sư Toán lớp 12 để học hình học không gian thứ 2 19:00-21:00."));

        assertThat(response.requirement().teachingMode()).isNull();
        assertThat(response.missingRequiredFields()).contains("teachingMode");
    }

    @Test
    void explicitTeachingModeAndVietnameseSynonymsTakePrecedenceOverExtraction() {
        for (String message : List.of("Tìm gia sư Toán lớp 12 học online.",
                "Tìm gia sư Toán lớp 12 học qua mạng.")) {
            assertThat(analyzer(completeExtraction().withTeachingMode(TeachingMode.OFFLINE))
                    .analyze(new AnalyzeRequirementRequest(message)).requirement().teachingMode())
                    .as(message).isEqualTo(TeachingMode.ONLINE);
        }
        for (String message : List.of("Tìm gia sư Toán lớp 12 học offline.",
                "Tìm gia sư Toán lớp 12 học trực tiếp.",
                "Tìm gia sư Toán lớp 12 học tại nhà.")) {
            assertThat(analyzer(completeExtraction().withTeachingMode(TeachingMode.ONLINE))
                    .analyze(new AnalyzeRequirementRequest(message)).requirement().teachingMode())
                    .as(message).isEqualTo(TeachingMode.OFFLINE);
        }
    }

    @Test
    void explicitScheduleConstraintOverridesWrongExtractionWithoutPromotingPreferences() {
        for (String message : List.of("Tôi chỉ học được thứ 2 19:00-21:00.",
                "Tôi chỉ rảnh thứ 2 19:00-21:00.", "Tôi bắt buộc học thứ 2.",
                "Tôi không thể học ngày khác ngoài thứ 2.")) {
            assertThat(analyzer(completeExtraction().withScheduleMode(ConstraintMode.SOFT))
                    .analyze(new AnalyzeRequirementRequest(message)).requirement().scheduleConstraintMode())
                    .as(message).isEqualTo(ConstraintMode.HARD);
        }
        for (String message : List.of("Tôi ưu tiên học thứ 2.", "Tôi mong muốn học thứ 2.",
                "Nếu được, tôi học thứ 2.", "Tôi linh hoạt lịch học.")) {
            assertThat(analyzer(completeExtraction().withScheduleMode(ConstraintMode.HARD))
                    .analyze(new AnalyzeRequirementRequest(message)).requirement().scheduleConstraintMode())
                    .as(message).isEqualTo(ConstraintMode.SOFT);
        }
    }

    @Test
    void missingMultipleRequiredFieldsAreReportedDeterministically() {
        var extraction = completeExtraction()
                .withSubject(null)
                .withLevel(null)
                .withTeachingMode(null);

        var response = analyzer(extraction).analyze(
                new AnalyzeRequirementRequest("Em học lớp 12, mất gốc Toán và cần gia sư."));

        assertThat(response.status()).isEqualTo(ExtractionStatus.NEEDS_CLARIFICATION);
        assertThat(response.missingRequiredFields()).containsExactly("subject", "level", "teachingMode");
    }

    @Test
    void budgetRangeIsPreserved() {
        var response = analyzer(completeExtraction().withBudget(new Budget(
                BigDecimal.valueOf(200_000),
                BigDecimal.valueOf(300_000),
                null,
                "VND",
                "SESSION",
                false
        ))).analyze(request());

        assertThat(response.requirement().budget().min()).isEqualByComparingTo("200000");
        assertThat(response.requirement().budget().max()).isEqualByComparingTo("300000");
        assertThat(response.requirement().budget().target()).isNull();
    }

    @Test
    void maxBudgetExpressionIsPreservedWithoutInventingMinimum() {
        var response = analyzer(completeExtraction().withBudget(new Budget(
                null,
                BigDecimal.valueOf(300_000),
                null,
                "VND",
                "SESSION",
                false
        ))).analyze(request());

        assertThat(response.requirement().budget().min()).isNull();
        assertThat(response.requirement().budget().max()).isEqualByComparingTo("300000");
    }

    @Test
    void explicitMaximumRecoversBoundWhenGeminiReturnsOnlyTarget() {
        var response = analyzer(completeExtraction().withBudget(new Budget(
                null, null, BigDecimal.valueOf(260_000), "VND", "SESSION", false
        ))).analyze(new AnalyzeRequirementRequest(
                "Tìm gia sư Toán lớp 12 online, ngân sách tối đa 260000 đồng mỗi buổi."));

        assertThat(response.requirement().budget().min()).isNull();
        assertThat(response.requirement().budget().max()).isEqualByComparingTo("260000");
        assertThat(response.requirement().budget().target()).isEqualByComparingTo("260000");
    }

    @Test
    void explicitMaximumRecoversBoundWhenGeminiOmitsBudget() {
        var response = analyzer(completeExtraction().withBudget(null)).analyze(new AnalyzeRequirementRequest(
                "Tìm gia sư Toán lớp 12 online, ngân sách tối đa 260000 đồng mỗi buổi."));

        assertThat(response.requirement().budget().min()).isNull();
        assertThat(response.requirement().budget().max()).isEqualByComparingTo("260000");
        assertThat(response.requirement().budget().target()).isNull();
    }

    @Test
    void explicitMinimumDoesNotInventMaximum() {
        var response = analyzer(completeExtraction().withBudget(new Budget(
                null, null, BigDecimal.valueOf(200_000), "VND", "SESSION", false
        ))).analyze(new AnalyzeRequirementRequest(
                "Tìm gia sư Toán lớp 12 online, ngân sách ít nhất 200000 đồng mỗi buổi."));

        assertThat(response.requirement().budget().min()).isEqualByComparingTo("200000");
        assertThat(response.requirement().budget().max()).isNull();
    }

    @Test
    void approximateBudgetUsesTargetWithoutInventingRange() {
        var response = analyzer(completeExtraction()).analyze(request());

        assertThat(response.requirement().budget().min()).isNull();
        assertThat(response.requirement().budget().max()).isNull();
        assertThat(response.requirement().budget().target()).isEqualByComparingTo("250000");
        assertThat(response.requirement().budget().approximate()).isTrue();
    }

    @Test
    void exactScheduleKeepsExactTimes() {
        var response = analyzer(completeExtraction().withSchedules(List.of(
                new PreferredSchedule(2, "18:30", "20:30", null)
        ))).analyze(request());

        assertThat(response.requirement().preferredSchedules().getFirst().dayOfWeek()).isEqualTo(2);
        assertThat(response.requirement().preferredSchedules().getFirst().startTime()).isEqualTo("18:30");
        assertThat(response.requirement().preferredSchedules().getFirst().endTime()).isEqualTo("20:30");
    }

    @Test
    void approximateEveningScheduleDoesNotInventTimes() {
        var response = analyzer(completeExtraction().withSchedules(List.of(
                new PreferredSchedule(2, null, null, TimeOfDayHint.EVENING)
        ))).analyze(request());

        assertThat(response.requirement().preferredSchedules().getFirst().dayOfWeek()).isEqualTo(2);
        assertThat(response.requirement().preferredSchedules().getFirst().startTime()).isNull();
        assertThat(response.requirement().preferredSchedules().getFirst().timeOfDayHint()).isEqualTo(TimeOfDayHint.EVENING);
    }

    @Test
    void multipleDaysArePreserved() {
        var response = analyzer(completeExtraction()).analyze(request());

        assertThat(response.requirement().preferredSchedules())
                .extracting(PreferredSchedule::dayOfWeek)
                .containsExactly(2, 4);
    }

    @Test
    void explicitSourceRangeIsRecoveredForEveryExtractedDay() {
        var extraction = completeExtraction().withSchedules(List.of(
                new PreferredSchedule(2, null, null, TimeOfDayHint.EVENING),
                new PreferredSchedule(4, null, null, TimeOfDayHint.EVENING),
                new PreferredSchedule(6, null, null, TimeOfDayHint.EVENING)
        ));

        var response = analyzer(extraction).analyze(new AnalyzeRequirementRequest(
                "Học thứ 2, 4, 6 từ 19:00 đến 21:00, môn Toán lớp 12 online."));

        assertThat(response.requirement().preferredSchedules())
                .allSatisfy(schedule -> {
                    assertThat(schedule.startTime()).isEqualTo("19:00");
                    assertThat(schedule.endTime()).isEqualTo("21:00");
                });
    }

    @Test
    void vietnameseHourRangeIsConvertedToTwentyFourHourTime() {
        var extraction = completeExtraction().withSchedules(List.of(
                new PreferredSchedule(2, null, null, TimeOfDayHint.EVENING)
        ));

        var response = analyzer(extraction).analyze(new AnalyzeRequirementRequest(
                "Tôi học thứ 2 từ 7 giờ tối đến 9 giờ tối."));

        assertThat(response.requirement().preferredSchedules().getFirst().startTime()).isEqualTo("19:00");
        assertThat(response.requirement().preferredSchedules().getFirst().endTime()).isEqualTo("21:00");
    }

    @Test
    void compactVietnameseHourRangeIsRecovered() {
        var extraction = completeExtraction().withSchedules(List.of(
                new PreferredSchedule(2, null, null, TimeOfDayHint.EVENING)
        ));

        var response = analyzer(extraction).analyze(new AnalyzeRequirementRequest(
                "Học thứ 2 lúc 19h-21h."));

        assertThat(response.requirement().preferredSchedules().getFirst().startTime()).isEqualTo("19:00");
        assertThat(response.requirement().preferredSchedules().getFirst().endTime()).isEqualTo("21:00");
    }

    @Test
    void dayOnlyOrApproximateEveningDoesNotInventExactRange() {
        var extraction = completeExtraction().withSchedules(List.of(
                new PreferredSchedule(2, null, null, TimeOfDayHint.EVENING)
        ));

        var response = analyzer(extraction).analyze(new AnalyzeRequirementRequest("Chỉ học thứ 2 vào buổi tối."));

        assertThat(response.requirement().preferredSchedules().getFirst().startTime()).isNull();
        assertThat(response.requirement().preferredSchedules().getFirst().endTime()).isNull();
    }

    @Test
    void conflictingSourceRangesAreNotAppliedToEveryDay() {
        var extraction = completeExtraction().withSchedules(List.of(
                new PreferredSchedule(2, null, null, TimeOfDayHint.EVENING),
                new PreferredSchedule(4, null, null, TimeOfDayHint.EVENING)
        ));

        var response = analyzer(extraction).analyze(new AnalyzeRequirementRequest(
                "Thứ 2 học 19h-21h, thứ 4 học 20h-22h."));

        assertThat(response.requirement().preferredSchedules())
                .allSatisfy(schedule -> {
                    assertThat(schedule.startTime()).isNull();
                    assertThat(schedule.endTime()).isNull();
                });
    }

    @Test
    void explicitToeicTargetRecoversMissingLevelHint() {
        var extraction = completeExtraction()
                .withSubject("TOEIC")
                .withLevel(null)
                .withLearningGoal("Mục tiêu đạt 650 điểm");

        for (String message : List.of(
                "Tìm gia sư TOEIC để đạt 650 điểm, học offline.",
                "Tôi cần gia sư TOEIC mục tiêu 650+, học offline.",
                "Em muốn học TOEIC 650+, học offline.",
                "Em muốn ôn TOEIC band 650 học offline."
        )) {
            var response = analyzer(extraction).analyze(new AnalyzeRequirementRequest(message));

            assertThat(response.requirement().levelHint()).as(message).isEqualTo("650+");
            assertThat(response.missingRequiredFields()).as(message).doesNotContain("level");
        }
    }

    @Test
    void toeicBudgetNumberIsNotMisreadAsTargetLevel() {
        var extraction = completeExtraction()
                .withSubject("TOEIC")
                .withLevel(null)
                .withLearningGoal(null);

        var response = analyzer(extraction).analyze(new AnalyzeRequirementRequest(
                "Tìm gia sư TOEIC, ngân sách 200.000 đồng mỗi buổi."));

        assertThat(response.requirement().levelHint()).isNull();
        assertThat(response.missingRequiredFields()).contains("level");
    }

    @Test
    void weakTopicsAndTutorPreferencesAreSeparatedFromGoal() {
        var response = analyzer(completeExtraction()).analyze(request());

        assertThat(response.requirement().learningGoal()).isEqualTo("Ôn thi tốt nghiệp");
        assertThat(response.requirement().weakTopics()).containsExactly("Tích phân");
        assertThat(response.requirement().tutorPreferences())
                .containsExactly("Dạy chậm", "Kiên nhẫn", "Giải thích dễ hiểu");
    }

    @Test
    void irrelevantInputIsInvalid() {
        var response = analyzer(new TestExtraction(false)).analyze(request());

        assertThat(response.status()).isEqualTo(ExtractionStatus.INVALID);
        assertThat(response.requirement().subjectHint()).isNull();
    }

    @Test
    void promptInjectionWithoutLegitimateRequirementIsInvalid() {
        var response = analyzer(new TestExtraction(false)
                .withAmbiguousFields(List.of("promptInjection"))).analyze(request());

        assertThat(response.status()).isEqualTo(ExtractionStatus.INVALID);
        assertThat(response.ambiguousFields()).containsExactly("promptInjection");
    }

    @Test
    void invalidGeminiMoneyAndScheduleOutputIsSanitized() {
        var extraction = completeExtraction()
                .withBudget(new Budget(
                        BigDecimal.valueOf(-100),
                        BigDecimal.valueOf(20_000_000),
                        null,
                        "USD",
                        "HOUR",
                        false
                ))
                .withSchedules(List.of(
                        new PreferredSchedule(9, "99:99", "18:00", TimeOfDayHint.EVENING),
                        new PreferredSchedule(2, "20:00", "18:00", null)
                ));

        var response = analyzer(extraction).analyze(request());

        assertThat(response.requirement().budget()).isNull();
        assertThat(response.requirement().preferredSchedules()).containsExactly(
                new PreferredSchedule(null, null, null, TimeOfDayHint.EVENING),
                new PreferredSchedule(2, null, null, null)
        );
    }

    @Test
    void duplicateListItemsAndSchedulesAreCollapsed() {
        var extraction = completeExtraction()
                .withWeakTopics(List.of("Tích phân", "Tích phân", "  "))
                .withSchedules(List.of(
                        new PreferredSchedule(2, null, null, TimeOfDayHint.EVENING),
                        new PreferredSchedule(2, null, null, TimeOfDayHint.EVENING)
                ));

        var response = analyzer(extraction).analyze(request());

        assertThat(response.requirement().weakTopics()).containsExactly("Tích phân");
        assertThat(response.requirement().preferredSchedules()).hasSize(1);
    }

    @Test
    void providerFailureIsNotConvertedToFakeExtraction() {
        RequirementExtractionClient failingClient = message -> {
            throw new GeminiUnavailableException("Gemini 503 high demand");
        };
        NaturalLanguageRequirementAnalyzer analyzer = new NaturalLanguageRequirementAnalyzer(failingClient);

        assertThatThrownBy(() -> analyzer.analyze(request()))
                .isInstanceOf(GeminiUnavailableException.class)
                .hasMessageContaining("503");
    }

    private NaturalLanguageRequirementAnalyzer analyzer(TestExtraction extraction) {
        return new NaturalLanguageRequirementAnalyzer(message -> extraction.toDto());
    }

    private AnalyzeRequirementRequest request() {
        return new AnalyzeRequirementRequest("Em học lớp 12, mất gốc Toán và muốn học online.");
    }

    private TestExtraction completeExtraction() {
        return completeExtraction(null, null, null, null, null);
    }

    private TestExtraction completeExtraction(String subject, String level, TeachingMode mode, Budget budget,
                                              List<PreferredSchedule> schedules) {
        return new TestExtraction(true)
                .withSubject(subject == null ? "Toán" : subject)
                .withLevel(level == null ? "Lớp 12" : level)
                .withTeachingMode(mode == null ? TeachingMode.ONLINE : mode)
                .withBudget(budget == null
                        ? new Budget(null, null, BigDecimal.valueOf(250_000), "VND", "SESSION", true)
                        : budget)
                .withSchedules(schedules == null
                        ? List.of(
                        new PreferredSchedule(2, null, null, TimeOfDayHint.EVENING),
                        new PreferredSchedule(4, null, null, TimeOfDayHint.EVENING)
                )
                        : schedules)
                .withLearningGoal("Ôn thi tốt nghiệp")
                .withWeakTopics(List.of("Tích phân"))
                .withTutorPreferences(List.of("Dạy chậm", "Kiên nhẫn", "Giải thích dễ hiểu"));
    }

    private static final class TestExtraction {
        private final boolean relevant;
        private String subjectHint;
        private String levelHint;
        private TeachingMode teachingMode;
        private Budget budget;
        private List<PreferredSchedule> schedules = List.of();
        private String learningGoal;
        private List<String> weakTopics = List.of();
        private List<String> tutorPreferences = List.of();
        private List<String> ambiguousFields = List.of();
        private ConstraintMode scheduleMode;

        private TestExtraction(boolean relevant) {
            this.relevant = relevant;
        }

        TestExtraction withSubject(String subjectHint) {
            this.subjectHint = subjectHint;
            return this;
        }

        TestExtraction withLevel(String levelHint) {
            this.levelHint = levelHint;
            return this;
        }

        TestExtraction withTeachingMode(TeachingMode teachingMode) {
            this.teachingMode = teachingMode;
            return this;
        }

        TestExtraction withBudget(Budget budget) {
            this.budget = budget;
            return this;
        }

        TestExtraction withSchedules(List<PreferredSchedule> schedules) {
            this.schedules = schedules;
            return this;
        }

        TestExtraction withLearningGoal(String learningGoal) {
            this.learningGoal = learningGoal;
            return this;
        }

        TestExtraction withWeakTopics(List<String> weakTopics) {
            this.weakTopics = weakTopics;
            return this;
        }

        TestExtraction withTutorPreferences(List<String> tutorPreferences) {
            this.tutorPreferences = tutorPreferences;
            return this;
        }

        TestExtraction withAmbiguousFields(List<String> ambiguousFields) {
            this.ambiguousFields = ambiguousFields;
            return this;
        }

        TestExtraction withScheduleMode(ConstraintMode scheduleMode) {
            this.scheduleMode = scheduleMode;
            return this;
        }

        GeminiRequirementExtraction toDto() {
            return new GeminiRequirementExtraction(
                    relevant,
                    subjectHint,
                    levelHint,
                    teachingMode,
                    budget,
                    schedules,
                    learningGoal,
                    weakTopics,
                    tutorPreferences,
                    null,
                    ambiguousFields,
                    scheduleMode,
                    null
            );
        }
    }
}
