package iuh.fit.ai_service.service;

import iuh.fit.ai_service.client.TutorCandidateClient;
import iuh.fit.ai_service.dto.TutorMatchingDtos.AvailabilitySlot;
import iuh.fit.ai_service.dto.TutorMatchingDtos.Level;
import iuh.fit.ai_service.dto.TutorMatchingDtos.PreferredScheduleRequest;
import iuh.fit.ai_service.dto.TutorMatchingDtos.SafeLocation;
import iuh.fit.ai_service.dto.TutorMatchingDtos.SubjectCapability;
import iuh.fit.ai_service.dto.TutorMatchingDtos.TeachingMode;
import iuh.fit.ai_service.dto.TutorMatchingDtos.TutorCandidate;
import iuh.fit.ai_service.dto.TutorMatchingDtos.TutorMatchingRequest;
import iuh.fit.ai_service.dto.TutorMatchingDtos.TutorMatchingResponse;
import iuh.fit.ai_service.dto.RequirementAnalysisDtos.TimeOfDayHint;
import iuh.fit.ai_service.dto.RequirementAnalysisDtos.ConstraintMode;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class TutorMatchingServiceTest {
    private static final Long SUBJECT_ID = 10L;
    private static final Long LEVEL_ID = 100L;

    @Test
    void correctSubjectLevelAndModeIsEligible() {
        TutorMatchingResponse response = service(List.of(candidate(1L))).match(defaultRequest());

        assertThat(response.totalCandidates()).isEqualTo(1);
        assertThat(response.eligibleCandidates()).isEqualTo(1);
        assertThat(response.results()).hasSize(1);
        assertThat(response.results().getFirst().matchedSubject().subjectId()).isEqualTo(SUBJECT_ID);
        assertThat(response.results().getFirst().matchedSubject().levelId()).isEqualTo(LEVEL_ID);
    }

    @Test
    void wrongSubjectIsExcluded() {
        TutorCandidate candidate = candidate(1L, capability(99L, LEVEL_ID));

        TutorMatchingResponse response = service(List.of(candidate)).match(defaultRequest());

        assertThat(response.totalCandidates()).isEqualTo(1);
        assertThat(response.results()).isEmpty();
    }

    @Test
    void wrongLevelIsExcluded() {
        TutorCandidate candidate = candidate(1L, capability(SUBJECT_ID, 999L));

        TutorMatchingResponse response = service(List.of(candidate)).match(defaultRequest());

        assertThat(response.results()).isEmpty();
    }

    @Test
    void unsupportedTeachingModeIsExcluded() {
        TutorCandidate candidate = candidateBuilder(1L)
                .teachingModes(Set.of("OFFLINE"))
                .build();

        TutorMatchingResponse response = service(List.of(candidate)).match(defaultRequest());

        assertThat(response.results()).isEmpty();
    }

    @Test
    void unapprovedTutorIsExcluded() {
        TutorCandidate candidate = candidateBuilder(1L)
                .approved(false)
                .build();

        TutorMatchingResponse response = service(List.of(candidate)).match(defaultRequest());

        assertThat(response.results()).isEmpty();
    }

    @Test
    void exactBudgetMatchGetsStrongBudgetScore() {
        TutorCandidate candidate = candidateBuilder(1L)
                .capability(capability(BigDecimal.valueOf(200_000), BigDecimal.valueOf(250_000)))
                .build();

        var result = service(List.of(candidate)).match(defaultRequest()).results().getFirst();

        assertThat(result.scoreBreakdown().budget().normalizedScore()).isGreaterThanOrEqualTo(0.95);
    }

    @Test
    void partialBudgetOverlapGetsUsefulBudgetScore() {
        TutorCandidate candidate = candidateBuilder(1L)
                .capability(capability(BigDecimal.valueOf(240_000), BigDecimal.valueOf(280_000)))
                .build();

        var result = service(List.of(candidate)).match(defaultRequest()).results().getFirst();

        assertThat(result.scoreBreakdown().budget().normalizedScore()).isBetween(0.85, 1.0);
    }

    @Test
    void slightlyOutsideBudgetStaysEligibleWithLowerScore() {
        TutorCandidate candidate = candidateBuilder(1L)
                .capability(capability(BigDecimal.valueOf(260_000), BigDecimal.valueOf(300_000)))
                .build();

        var result = service(List.of(candidate)).match(defaultRequest()).results().getFirst();

        assertThat(result.scoreBreakdown().budget().normalizedScore()).isEqualTo(0.70);
        assertThat(result.matchPercentage()).isGreaterThan(0);
    }

    @Test
    void farOutsideBudgetIsVeryLowButNotHardExcluded() {
        TutorCandidate candidate = candidateBuilder(1L)
                .capability(capability(BigDecimal.valueOf(500_000), BigDecimal.valueOf(700_000)))
                .build();

        var result = service(List.of(candidate)).match(defaultRequest()).results().getFirst();

        assertThat(result.scoreBreakdown().budget().normalizedScore()).isEqualTo(0.05);
    }

    @Test
    void omittedConstraintModesRemainSoftForBackwardCompatibility() {
        TutorCandidate outsideBudget = candidateBuilder(1L)
                .capability(capability(BigDecimal.valueOf(500_000), BigDecimal.valueOf(700_000)))
                .availability(List.of(slot(3, "17:00", "21:00")))
                .build();

        TutorMatchingResponse response = service(List.of(outsideBudget)).match(defaultRequest());

        assertThat(response.results()).hasSize(1);
        assertThat(response.input().scheduleConstraintMode()).isEqualTo(ConstraintMode.SOFT);
        assertThat(response.input().budgetConstraintMode()).isEqualTo(ConstraintMode.SOFT);
    }

    @Test
    void hardScheduleRequiresEveryRequestedSlotBeforeRanking() {
        TutorCandidate onlyMonday = candidateBuilder(1L)
                .availability(List.of(slot(2, "17:00", "21:00")))
                .build();
        TutorMatchingRequest request = requestBuilder()
                .preferredSchedules(List.of(schedule(2, "18:00", "20:00"), schedule(4, "18:00", "20:00")))
                .scheduleConstraintMode(ConstraintMode.HARD)
                .build();

        TutorMatchingResponse response = service(List.of(onlyMonday)).match(request);

        assertThat(response.results()).isEmpty();
        assertThat(response.constraintFiltering().scheduleExcludedCandidates()).isEqualTo(1);
        assertThat(response.constraintFiltering().relaxationSuggestions()).isNotEmpty();
    }

    @Test
    void hardBudgetRejectsOutsideAndMissingTuitionEvidence() {
        TutorCandidate outside = candidateBuilder(1L)
                .capability(capability(BigDecimal.valueOf(500_000), BigDecimal.valueOf(700_000)))
                .build();
        TutorCandidate missing = candidateBuilder(2L)
                .capability(capability(BigDecimal.valueOf(200_000), null))
                .build();
        TutorMatchingRequest request = requestBuilder().budgetConstraintMode(ConstraintMode.HARD).build();

        TutorMatchingResponse response = service(List.of(outside, missing)).match(request);

        assertThat(response.results()).isEmpty();
        assertThat(response.constraintFiltering().budgetExcludedCandidates()).isEqualTo(2);
        assertThat(response.relaxedCriteria()).isEmpty();
    }

    @Test
    void maximumOnlyBudgetFiltersOnlyTuitionAboveMaximum() {
        TutorCandidate affordable = candidateBuilder(1L)
                .capability(capability(BigDecimal.valueOf(100_000), BigDecimal.valueOf(150_000))).build();
        TutorCandidate expensive = candidateBuilder(2L)
                .capability(capability(BigDecimal.valueOf(270_000), BigDecimal.valueOf(300_000))).build();
        TutorMatchingRequest request = requestBuilder().budgetMin(null)
                .budgetMax(BigDecimal.valueOf(260_000)).budgetConstraintMode(ConstraintMode.HARD).build();

        TutorMatchingResponse response = service(List.of(affordable, expensive)).match(request);

        assertThat(response.results()).extracting("tutorId").containsExactly(1L);
        assertThat(response.constraintFiltering().budgetExcludedCandidates()).isEqualTo(1);
    }

    @Test
    void minimumOnlyBudgetScoresAsOpenEndedAndHardFiltersOnlyBelowMinimum() {
        TutorCandidate above = candidateBuilder(1L)
                .capability(capability(BigDecimal.valueOf(300_000), BigDecimal.valueOf(350_000))).build();
        TutorCandidate below = candidateBuilder(2L)
                .capability(capability(BigDecimal.valueOf(100_000), BigDecimal.valueOf(150_000))).build();
        TutorMatchingRequest request = requestBuilder().budgetMin(BigDecimal.valueOf(200_000))
                .budgetMax(null).budgetConstraintMode(ConstraintMode.HARD).build();

        TutorMatchingResponse hard = service(List.of(above, below)).match(request);
        assertThat(hard.results()).extracting("tutorId").containsExactly(1L);
        assertThat(hard.results().getFirst().scoreBreakdown().budget().normalizedScore()).isEqualTo(1.0);
        assertThat(hard.constraintFiltering().budgetExcludedCandidates()).isEqualTo(1);

        TutorMatchingResponse soft = service(List.of(above, below)).match(requestBuilder()
                .budgetMin(BigDecimal.valueOf(200_000)).budgetMax(null)
                .budgetConstraintMode(ConstraintMode.SOFT).build());
        assertThat(soft.results()).hasSize(2);
        assertThat(soft.constraintFiltering().budgetExcludedCandidates()).isZero();
    }

    @Test
    void combinedHardConstraintsKeepOnlyCandidatesMeetingEveryMandatoryCriterion() {
        TutorCandidate accepted = candidateBuilder(1L)
                .availability(List.of(slot(2, "17:00", "21:00"), slot(4, "17:00", "21:00")))
                .build();
        TutorCandidate scheduleConflict = candidateBuilder(2L)
                .availability(List.of(slot(2, "17:00", "21:00")))
                .build();
        TutorCandidate budgetConflict = candidateBuilder(3L)
                .availability(List.of(slot(2, "17:00", "21:00"), slot(4, "17:00", "21:00")))
                .capability(capability(BigDecimal.valueOf(500_000), BigDecimal.valueOf(700_000)))
                .build();
        TutorMatchingRequest request = requestBuilder()
                .preferredSchedules(List.of(schedule(2, "18:00", "20:00"), schedule(4, "18:00", "20:00")))
                .scheduleConstraintMode(ConstraintMode.HARD)
                .budgetConstraintMode(ConstraintMode.HARD)
                .build();

        TutorMatchingResponse response = service(List.of(accepted, scheduleConflict, budgetConflict)).match(request);

        assertThat(response.results()).extracting("tutorId").containsExactly(1L);
        assertThat(response.constraintFiltering().scheduleExcludedCandidates()).isEqualTo(1);
        assertThat(response.constraintFiltering().budgetExcludedCandidates()).isEqualTo(1);
    }

    @Test
    void fullScheduleCoverageGetsFullScheduleScore() {
        TutorCandidate candidate = candidateBuilder(1L)
                .availability(List.of(slot(2, "17:00", "21:00")))
                .build();

        var result = service(List.of(candidate)).match(defaultRequest()).results().getFirst();

        assertThat(result.scoreBreakdown().schedule().normalizedScore()).isEqualTo(1.0);
    }

    @Test
    void partialScheduleCompatibilityGetsPartialScore() {
        TutorCandidate candidate = candidateBuilder(1L)
                .availability(List.of(slot(2, "19:00", "21:00")))
                .build();

        var result = service(List.of(candidate)).match(defaultRequest()).results().getFirst();

        assertThat(result.scoreBreakdown().schedule().normalizedScore()).isBetween(0.1, 0.8);
    }

    @Test
    void noScheduleCompatibilityGetsZeroScheduleScore() {
        TutorCandidate candidate = candidateBuilder(1L)
                .availability(List.of(slot(3, "17:00", "21:00")))
                .build();

        var result = service(List.of(candidate)).match(defaultRequest()).results().getFirst();

        assertThat(result.scoreBreakdown().schedule().normalizedScore()).isZero();
    }

    @Test
    void multipleStudentSchedulesAverageCoverage() {
        TutorCandidate candidate = candidateBuilder(1L)
                .availability(List.of(slot(2, "17:00", "21:00")))
                .build();
        TutorMatchingRequest request = requestBuilder()
                .preferredSchedules(List.of(schedule(2, "18:00", "20:00"), schedule(4, "18:00", "20:00")))
                .build();

        var result = service(List.of(candidate)).match(request).results().getFirst();

        assertThat(result.scoreBreakdown().schedule().normalizedScore()).isEqualTo(0.5);
    }

    @Test
    void dayOnlyScheduleRemainsAUsefulMatchingSignal() {
        TutorMatchingRequest request = requestBuilder()
                .preferredSchedules(List.of(new PreferredScheduleRequest(2, null, null, null)))
                .build();

        var result = service(List.of(candidate(1L))).match(request).results().getFirst();

        assertThat(result.scoreBreakdown().schedule().normalizedScore()).isEqualTo(0.80);
    }

    @Test
    void timeOfDayHintMatchesBroadAvailabilityWithoutExactTimes() {
        TutorMatchingRequest request = requestBuilder()
                .preferredSchedules(List.of(new PreferredScheduleRequest(2, null, null, TimeOfDayHint.EVENING)))
                .build();

        var result = service(List.of(candidate(1L))).match(request).results().getFirst();

        assertThat(result.scoreBreakdown().schedule().normalizedScore()).isEqualTo(1.0);
    }

    @Test
    void qualitativeExperiencePreferenceUsesRelativeCandidateExperience() {
        TutorCandidate lessExperienced = candidateBuilder(1L).capability(capability(2)).build();
        TutorCandidate moreExperienced = candidateBuilder(2L).capability(capability(8)).build();
        TutorMatchingRequest request = requestBuilder()
                .tutorPreferences(List.of("uu tien gia su nhieu kinh nghiem"))
                .build();

        TutorMatchingResponse response = service(List.of(lessExperienced, moreExperienced)).match(request);

        assertThat(response.results().getFirst().tutorId()).isEqualTo(2L);
        assertThat(response.results().getFirst().scoreBreakdown().criteria())
                .extracting("criterion")
                .contains("experience");
        assertThat(response.results().getFirst().scoreBreakdown().experience().normalizedScore()).isEqualTo(1.0);
        assertThat(response.results().get(1).scoreBreakdown().experience().normalizedScore()).isEqualTo(0.25);
    }

    @Test
    void explicitPreferenceForMethodOverYearsDoesNotActivateExperienceCriterion() {
        TutorMatchingRequest request = requestBuilder()
                .tutorPreferences(List.of("uu tien chuyen mon va phuong phap hon la so nam kinh nghiem"))
                .build();

        var result = service(List.of(candidate(1L))).match(request).results().getFirst();

        assertThat(result.scoreBreakdown().criteria()).extracting("criterion").doesNotContain("experience");
        assertThat(result.scoreBreakdown().experience().weight()).isZero();
    }

    @Test
    void explicitWeakTopicOutweighsGenericGoalAndStyleTerms() {
        TutorCandidate topicSpecialist = candidateBuilder(1L)
                .capability(capability(5, "Chuyen hinh hoc lop 12"))
                .build();
        TutorCandidate genericExamTutor = candidateBuilder(2L)
                .capability(capability(5, "On thi va giang de hieu"))
                .build();
        TutorMatchingRequest request = requestBuilder()
                .learningGoal("on thi")
                .weakTopics(List.of("hinh hoc"))
                .tutorPreferences(List.of("giang de hieu"))
                .build();

        TutorMatchingResponse response = service(List.of(genericExamTutor, topicSpecialist)).match(request);

        assertThat(response.results().getFirst().tutorId()).isEqualTo(1L);
    }

    @Test
    void lexicalMatchingUsesWholeTokensInsteadOfSubstrings() {
        TutorCandidate substringOnly = candidateBuilder(1L)
                .capability(capability(5, "Thien ve dai so"))
                .build();
        TutorCandidate exactExamTerm = candidateBuilder(2L)
                .capability(capability(5, "On thi lop 12"))
                .build();
        TutorMatchingRequest request = requestBuilder()
                .learningGoal("thi")
                .weakTopics(List.of())
                .build();

        TutorMatchingResponse response = service(List.of(substringOnly, exactExamTerm)).match(request);

        assertThat(response.results().getFirst().tutorId()).isEqualTo(2L);
    }

    @Test
    void onlineLocationIsNotPenalized() {
        TutorCandidate candidate = candidateBuilder(1L)
                .location(new SafeLocation(null, null, null, null, null))
                .build();

        var result = service(List.of(candidate)).match(defaultRequest()).results().getFirst();

        assertThat(result.scoreBreakdown().location().normalizedScore()).isEqualTo(1.0);
    }

    @Test
    void offlineSameCommuneScoresHighest() {
        var result = service(List.of(candidate(1L)))
                .match(offlineRequest("79", "26734"))
                .results()
                .getFirst();

        assertThat(result.scoreBreakdown().location().normalizedScore()).isEqualTo(1.0);
    }

    @Test
    void offlineSameProvinceDifferentCommuneScoresPartial() {
        var result = service(List.of(candidate(1L)))
                .match(offlineRequest("79", "99999"))
                .results()
                .getFirst();

        assertThat(result.scoreBreakdown().location().normalizedScore()).isEqualTo(0.75);
    }

    @Test
    void offlineLocationMismatchScoresLow() {
        var result = service(List.of(candidate(1L)))
                .match(offlineRequest("01", null))
                .results()
                .getFirst();

        assertThat(result.scoreBreakdown().location().normalizedScore()).isEqualTo(0.15);
    }

    @Test
    void zeroReviewsReceiveNeutralRatingTreatment() {
        TutorCandidate candidate = candidateBuilder(1L)
                .rating(0.0, 0L)
                .build();

        TutorMatchingRequest request = requestBuilder()
                .tutorPreferences(List.of("Ưu tiên gia sư có đánh giá tốt"))
                .build();
        var result = service(List.of(candidate)).match(request).results().getFirst();

        assertThat(result.scoreBreakdown().ratingConfidence().normalizedScore()).isEqualTo(0.58);
        assertThat(result.missingData()).contains("reviews");
    }

    @Test
    void confidenceAwareRatingPrefersManyStrongReviewsOverSinglePerfectReview() {
        TutorCandidate singlePerfect = candidateBuilder(1L)
                .name("Single Perfect")
                .rating(5.0, 1L)
                .build();
        TutorCandidate manyStrong = candidateBuilder(2L)
                .name("Many Strong")
                .rating(4.8, 30L)
                .build();

        TutorMatchingRequest request = requestBuilder()
                .tutorPreferences(List.of("Ưu tiên gia sư có đánh giá tốt"))
                .build();
        TutorMatchingResponse response = service(List.of(singlePerfect, manyStrong)).match(request);

        assertThat(response.results().getFirst().tutorId()).isEqualTo(2L);
        assertThat(response.results().getFirst().scoreBreakdown().ratingConfidence().weightedScore())
                .isGreaterThan(response.results().get(1).scoreBreakdown().ratingConfidence().weightedScore());
    }

    @Test
    void missingOptionalSoftDataKeepsCandidateWithControlledScores() {
        TutorCandidate candidate = candidateBuilder(1L)
                .availability(List.of())
                .location(null)
                .rating(null, null)
                .capability(capabilityWithMissingSoftData())
                .build();

        var result = service(List.of(candidate)).match(offlineRequest("79", null)).results().getFirst();

        assertThat(result.missingData()).contains("tutorAvailability", "tutorLocation", "tutorTuition");
        assertThat(result.missingData()).doesNotContain("reviews", "experienceYears");
        assertThat(result.matchPercentage()).isBetween(0, 100);
    }

    @Test
    void noExactCandidateReturnsEmptyInsteadOfRelaxingHardRules() {
        TutorCandidate wrongSubject = candidate(1L, capability(99L, LEVEL_ID));

        TutorMatchingResponse response = service(List.of(wrongSubject)).match(defaultRequest());

        assertThat(response.results()).isEmpty();
        assertThat(response.relaxedCriteria()).isEmpty();
    }

    @Test
    void rankingTieBreakIsStableByTutorId() {
        TutorCandidate second = candidateBuilder(2L).name("Same").build();
        TutorCandidate first = candidateBuilder(1L).name("Same").build();

        TutorMatchingResponse response = service(List.of(second, first)).match(defaultRequest());

        assertThat(response.results()).extracting("tutorId").containsExactly(1L, 2L);
    }

    @Test
    void percentageAlwaysStaysInsideZeroToOneHundred() {
        TutorMatchingResponse response = service(List.of(candidate(1L))).match(defaultRequest());

        assertThat(response.results().getFirst().matchPercentage()).isBetween(0, 100);
    }

    @Test
    void scoreBreakdownWeightsAreConsistentWithFinalPercentage() {
        var result = service(List.of(candidate(1L))).match(defaultRequest()).results().getFirst();
        BigDecimal sum = result.scoreBreakdown().criteria().stream()
                .map(item -> item.contribution())
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        assertThat(result.scoreBreakdown().rawScore()).isEqualByComparingTo(sum);
        assertThat(result.scoreBreakdown().weights()).containsKeys("subjectLevel", "schedule", "budget", "specialty");
        assertThat(result.scoreBreakdown().weights().values().stream().mapToInt(Integer::intValue).sum()).isEqualTo(100);
    }

    @Test
    void scoreBreakdownUsesVietnameseDiacriticsInVisibleText() {
        TutorMatchingRequest request = requestBuilder()
                .tutorPreferences(List.of("Ưu tiên gia sư có đánh giá tốt", "Tối thiểu 3 năm kinh nghiệm"))
                .build();

        var result = service(List.of(candidate(1L))).match(request).results().getFirst();

        assertThat(result.scoreBreakdown().criteria()).extracting("label")
                .contains("Môn học và trình độ", "Kinh nghiệm", "Độ tin cậy đánh giá", "Mục tiêu và chủ đề cần cải thiện");
        assertThat(result.scoreBreakdown().criteria()).extracting("policy")
                .allSatisfy(policy -> assertThat((String) policy)
                        .doesNotContain("Gia su", "hoc phi", "lich", "ngu nghia", "muc tieu"));
    }

    @Test
    void matchingReasonsAreSupportedByFacts() {
        var result = service(List.of(candidate(1L))).match(offlineRequest("79", "26734")).results().getFirst();

        assertThat(result.matchingReasons()).hasSizeGreaterThanOrEqualTo(3);
        assertThat(result.matchingReasons()).anySatisfy(reason -> assertThat(reason).contains("khu vực"));
        assertThat(result.scoreBreakdown().location().normalizedScore()).isEqualTo(1.0);
    }

    @Test
    void explanationsUseTutorSpecificProfileEvidenceAndActualScheduleDays() {
        TutorMatchingRequest request = requestBuilder()
                .weakTopics(List.of("hình học không gian"))
                .tutorPreferences(List.of("giảng chậm từng bước"))
                .preferredSchedules(List.of(
                        schedule(2, "18:00", "20:00"),
                        schedule(4, "18:00", "20:00")
                ))
                .build();
        TutorCandidate tutor = candidateBuilder(1L)
                .capability(capability(5, "Chuyên hình học không gian, giảng chậm từng bước"))
                .availability(List.of(slot(2, "17:00", "21:00"), slot(4, "17:00", "21:00")))
                .build();

        var result = service(List.of(tutor)).match(request).results().getFirst();

        assertThat(result.matchingReasons()).hasSizeBetween(2, 4);
        assertThat(result.matchingReasons()).anySatisfy(reason -> assertThat(reason).contains("hình học không gian"));
        assertThat(result.matchingReasons()).anySatisfy(reason -> assertThat(reason).contains("Thứ 2", "Thứ 4"));
        assertThat(result.matchingReasons()).allSatisfy(reason -> assertThat(reason)
                .doesNotContain("semantic", "cosine", "normalizedScore"));
    }

    @Test
    void explanationDoesNotClaimUnsupportedTopicFromSemanticLikeContext() {
        TutorMatchingRequest request = requestBuilder()
                .weakTopics(List.of("hình học không gian"))
                .learningGoal("Cải thiện hình học để thi tốt")
                .build();
        TutorCandidate tutor = candidateBuilder(1L)
                .capability(capability(5, "Chuyên đại số và khảo sát hàm số"))
                .build();

        var result = service(List.of(tutor)).match(request).results().getFirst();

        assertThat(result.matchingReasons()).noneMatch(reason -> reason.contains("hình học không gian"));
        assertThat(result.mismatchReasons()).anySatisfy(reason -> assertThat(reason).contains("hình học không gian"));
    }

    @Test
    void negatedSpecialtyMentionsDoNotBecomePositiveMatchingReasons() {
        TutorMatchingRequest request = requestBuilder()
                .weakTopics(List.of("hình học không gian"))
                .build();
        for (String description : List.of(
                "Chưa có kinh nghiệm hình học không gian.",
                "Không chuyên hình học không gian.",
                "Chỉ dạy đại số, không dạy hình học không gian.",
                "Thiếu bằng chứng chuyên môn hình học không gian.")) {
            var result = service(List.of(candidateBuilder(1L)
                    .capability(capability(5, description)).build())).match(request).results().getFirst();
            assertThat(result.matchingReasons()).as(description)
                    .noneMatch(reason -> reason.contains("nhấn mạnh") && reason.contains("hình học không gian"));
        }
    }

    @Test
    void p2Tutor920033DescriptionAndBioDoNotClaimGeometryStrength() {
        TutorMatchingRequest request = requestBuilder().weakTopics(List.of("hình học không gian")).build();
        var tutor = candidateBuilder(920033L)
                .bio("Tôi thích giúp học sinh lớp 12 hiểu bản chất hàm số và cực trị. Tôi chưa có nhiều kinh nghiệm hướng dẫn hình học không gian.")
                .capability(capability(5, "Thế mạnh khảo sát hàm số và đại số. Chưa có nhiều kinh nghiệm hình học không gian dù cùng môn Toán lớp 12."))
                .build();
        var result = service(List.of(tutor)).match(request).results().getFirst();

        assertThat(result.matchingReasons()).noneMatch(reason -> reason.contains("nhấn mạnh") && reason.contains("hình học không gian"));
        assertThat(result.mismatchReasons()).anySatisfy(reason -> assertThat(reason).contains("hình học không gian"));
    }

    @Test
    void independentPositiveSpecialtyEvidenceSurvivesASeparateLimitation() {
        TutorMatchingRequest request = requestBuilder().weakTopics(List.of("hình học không gian")).build();
        var tutor = candidateBuilder(1L)
                .bio("Có thế mạnh hình học không gian và đã hướng dẫn nhiều học sinh. Chưa có kinh nghiệm luyện thi Olympic.")
                .capability(capability(5, "Hướng dẫn hình học không gian."))
                .build();
        var result = service(List.of(tutor)).match(request).results().getFirst();

        assertThat(result.matchingReasons()).anySatisfy(reason -> assertThat(reason).contains("hình học không gian"));
    }

    @Test
    void positiveEvidenceForSameTopicSurvivesSeparateQualifiedLimitation() {
        TutorMatchingRequest request = requestBuilder().weakTopics(List.of("hình học không gian")).build();
        var tutor = candidateBuilder(1L)
                .bio("Có thế mạnh hình học không gian. Chưa có nhiều kinh nghiệm luyện đội tuyển hình học không gian.")
                .capability(capability(5, "Hướng dẫn hình học không gian cho học sinh lớp 12."))
                .build();

        var result = service(List.of(tutor)).match(request).results().getFirst();

        assertThat(result.matchingReasons()).anySatisfy(reason -> assertThat(reason).contains("hình học không gian"));
    }

    @Test
    void partialScheduleAndRelativeExperienceProduceSupportedMismatches() {
        TutorMatchingRequest request = requestBuilder()
                .preferredSchedules(List.of(
                        schedule(2, "18:00", "20:00"),
                        schedule(4, "18:00", "20:00")
                ))
                .tutorPreferences(List.of("Ưu tiên gia sư nhiều kinh nghiệm"))
                .build();
        TutorCandidate lessExperienced = candidateBuilder(1L)
                .capability(capability(2, "Ôn thi và củng cố kiến thức"))
                .availability(List.of(slot(2, "17:00", "21:00")))
                .build();
        TutorCandidate benchmark = candidateBuilder(2L)
                .capability(capability(8, "Ôn thi và củng cố kiến thức"))
                .availability(List.of(slot(2, "17:00", "21:00"), slot(4, "17:00", "21:00")))
                .build();

        var result = service(List.of(lessExperienced, benchmark)).match(request).results().stream()
                .filter(item -> item.tutorId().equals(1L))
                .findFirst()
                .orElseThrow();

        assertThat(result.mismatchReasons()).hasSizeBetween(1, 2);
        assertThat(result.mismatchReasons()).anySatisfy(reason -> assertThat(reason).contains("Thứ 2"));
        assertThat(result.mismatchReasons()).anySatisfy(reason -> assertThat(reason).contains("2 năm kinh nghiệm"));
    }

    @Test
    void absentOptionalCriteriaAreNotPartOfDynamicDenominator() {
        TutorMatchingRequest request = requestBuilder()
                .budgetMin(null)
                .budgetMax(null)
                .preferredSchedules(List.of())
                .learningGoal(null)
                .build();

        var result = service(List.of(candidate(1L))).match(request).results().getFirst();

        assertThat(result.scoreBreakdown().criteria()).extracting("criterion").containsExactly("subjectLevel");
        assertThat(result.matchPercentage()).isEqualTo(100);
        assertThat(result.scoreBreakdown().budget().weight()).isZero();
        assertThat(result.scoreBreakdown().schedule().weight()).isZero();
    }

    private TutorMatchingService service(List<TutorCandidate> candidates) {
        TutorCandidateClient client = (subjectId, levelId, teachingMode) -> candidates;
        return new TutorMatchingService(client, null, new HybridMatchingProperties(false, 3.0));
    }

    private TutorMatchingRequest defaultRequest() {
        return requestBuilder().build();
    }

    private TutorMatchingRequest offlineRequest(String provinceCode, String communeCode) {
        return requestBuilder()
                .teachingMode(TeachingMode.OFFLINE)
                .provinceCode(provinceCode)
                .communeCode(communeCode)
                .build();
    }

    private RequestBuilder requestBuilder() {
        return new RequestBuilder();
    }

    private PreferredScheduleRequest schedule(int dayOfWeek, String startTime, String endTime) {
        return new PreferredScheduleRequest(dayOfWeek, startTime, endTime);
    }

    private AvailabilitySlot slot(int dayOfWeek, String startTime, String endTime) {
        return new AvailabilitySlot(1L, dayOfWeek, startTime, endTime);
    }

    private TutorCandidate candidate(Long id) {
        return candidateBuilder(id).build();
    }

    private TutorCandidate candidate(Long id, SubjectCapability capability) {
        return candidateBuilder(id).capability(capability).build();
    }

    private CandidateBuilder candidateBuilder(Long id) {
        return new CandidateBuilder(id);
    }

    private SubjectCapability capability(Long subjectId, Long levelId) {
        return new SubjectCapability(
                1000L + subjectId,
                subjectId,
                "Toán",
                30L,
                "Tự nhiên",
                List.of(new Level(levelId, "Lớp 12")),
                5,
                BigDecimal.valueOf(200_000),
                BigDecimal.valueOf(250_000),
                "Ôn thi và củng cố kiến thức"
        );
    }

    private SubjectCapability capability(BigDecimal tuitionMin, BigDecimal tuitionMax) {
        return new SubjectCapability(
                1000L,
                SUBJECT_ID,
                "Toán",
                30L,
                "Tự nhiên",
                List.of(new Level(LEVEL_ID, "Lớp 12")),
                5,
                tuitionMin,
                tuitionMax,
                "Ôn thi và củng cố kiến thức"
        );
    }

    private SubjectCapability capability(Integer experienceYears) {
        return capability(experienceYears, "On thi va cung co kien thuc");
    }

    private SubjectCapability capability(Integer experienceYears, String description) {
        return new SubjectCapability(
                1000L,
                SUBJECT_ID,
                "Toan",
                30L,
                "Tu nhien",
                List.of(new Level(LEVEL_ID, "Lop 12")),
                experienceYears,
                BigDecimal.valueOf(200_000),
                BigDecimal.valueOf(250_000),
                description
        );
    }

    private SubjectCapability capabilityWithMissingSoftData() {
        return new SubjectCapability(
                1000L,
                SUBJECT_ID,
                "Toán",
                30L,
                "Tự nhiên",
                List.of(new Level(LEVEL_ID, "Lớp 12")),
                null,
                null,
                null,
                null
        );
    }

    private final class RequestBuilder {
        private TeachingMode teachingMode = TeachingMode.ONLINE;
        private BigDecimal budgetMin = BigDecimal.valueOf(200_000);
        private BigDecimal budgetMax = BigDecimal.valueOf(250_000);
        private String provinceCode;
        private String communeCode;
        private List<PreferredScheduleRequest> preferredSchedules = List.of(schedule(2, "18:00", "20:00"));
        private String learningGoal = "Muốn học chắc kiến thức nền";
        private List<String> weakTopics = List.of();
        private List<String> tutorPreferences = List.of();
        private ConstraintMode scheduleConstraintMode;
        private ConstraintMode budgetConstraintMode;

        RequestBuilder teachingMode(TeachingMode teachingMode) {
            this.teachingMode = teachingMode;
            return this;
        }

        RequestBuilder provinceCode(String provinceCode) {
            this.provinceCode = provinceCode;
            return this;
        }

        RequestBuilder communeCode(String communeCode) {
            this.communeCode = communeCode;
            return this;
        }

        RequestBuilder preferredSchedules(List<PreferredScheduleRequest> preferredSchedules) {
            this.preferredSchedules = preferredSchedules;
            return this;
        }

        RequestBuilder budgetMin(BigDecimal budgetMin) {
            this.budgetMin = budgetMin;
            return this;
        }

        RequestBuilder budgetMax(BigDecimal budgetMax) {
            this.budgetMax = budgetMax;
            return this;
        }

        RequestBuilder learningGoal(String learningGoal) {
            this.learningGoal = learningGoal;
            return this;
        }

        RequestBuilder weakTopics(List<String> weakTopics) {
            this.weakTopics = weakTopics;
            return this;
        }

        RequestBuilder tutorPreferences(List<String> tutorPreferences) {
            this.tutorPreferences = tutorPreferences;
            return this;
        }

        RequestBuilder scheduleConstraintMode(ConstraintMode scheduleConstraintMode) {
            this.scheduleConstraintMode = scheduleConstraintMode;
            return this;
        }

        RequestBuilder budgetConstraintMode(ConstraintMode budgetConstraintMode) {
            this.budgetConstraintMode = budgetConstraintMode;
            return this;
        }

        TutorMatchingRequest build() {
            return new TutorMatchingRequest(
                    SUBJECT_ID,
                    LEVEL_ID,
                    teachingMode,
                    budgetMin,
                    budgetMax,
                    provinceCode,
                    communeCode,
                    preferredSchedules,
                    learningGoal,
                    weakTopics,
                    tutorPreferences,
                    scheduleConstraintMode,
                    budgetConstraintMode
            );
        }
    }

    private final class CandidateBuilder {
        private final Long id;
        private String name;
        private String bio = "Bio";
        private boolean approved = true;
        private SafeLocation location = new SafeLocation("79", "TP. Hồ Chí Minh", "26734", "Phường 1", null);
        private Set<String> teachingModes = new LinkedHashSet<>(Set.of("ONLINE", "OFFLINE"));
        private SubjectCapability capability = TutorMatchingServiceTest.this.capability(SUBJECT_ID, LEVEL_ID);
        private List<AvailabilitySlot> availability = List.of(slot(2, "17:00", "21:00"));
        private Double averageRating = 4.8;
        private Long reviewCount = 30L;

        CandidateBuilder(Long id) {
            this.id = id;
            this.name = "Tutor " + id;
        }

        CandidateBuilder name(String name) {
            this.name = name;
            return this;
        }

        CandidateBuilder bio(String bio) {
            this.bio = bio;
            return this;
        }

        CandidateBuilder approved(boolean approved) {
            this.approved = approved;
            return this;
        }

        CandidateBuilder location(SafeLocation location) {
            this.location = location;
            return this;
        }

        CandidateBuilder teachingModes(Set<String> teachingModes) {
            this.teachingModes = teachingModes;
            return this;
        }

        CandidateBuilder capability(SubjectCapability capability) {
            this.capability = capability;
            return this;
        }

        CandidateBuilder availability(List<AvailabilitySlot> availability) {
            this.availability = availability;
            return this;
        }

        CandidateBuilder rating(Double averageRating, Long reviewCount) {
            this.averageRating = averageRating;
            this.reviewCount = reviewCount;
            return this;
        }

        TutorCandidate build() {
            return new TutorCandidate(
                    id,
                    920000L + id,
                    name,
                    null,
                    bio,
                    approved,
                    location,
                    teachingModes,
                    new ArrayList<>(List.of(capability)),
                    capability.tuitionMin(),
                    availability,
                    averageRating,
                    reviewCount,
                    2L,
                    null
            );
        }
    }
}

