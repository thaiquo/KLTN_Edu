package iuh.fit.contract_service.config.security;

import iuh.fit.contract_service.entity.ContractAgreement;
import iuh.fit.contract_service.entity.Dispute;
import iuh.fit.contract_service.entity.SessionSettlement;
import iuh.fit.contract_service.enums.DisputeStatus;
import iuh.fit.contract_service.enums.SettlementOutcome;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigInteger;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ContractAccessControlTest {

    private final ContractAccessControl accessControl = new ContractAccessControl();

    @Test
    void studentActiveRoleSeesOnlyStudentAgreementsEvenWhenUserAlsoHasTutorRole() {
        ContractAgreement studentAgreement = agreement(1L, "student@example.com", 20L, "tutor@example.com", "staff@example.com");
        ContractAgreement tutorAgreement = agreement(3L, "other-student@example.com", 1L, "student@example.com", "student@example.com");
        ContractAgreement otherAgreement = agreement(4L, "other@example.com", 5L, "other-tutor@example.com", "staff@example.com");
        ContractUserPrincipal user = user(1L, "student@example.com", "STUDENT", "STUDENT", "TUTOR");

        List<ContractAgreement> filtered = accessControl.filterAgreements(
                List.of(studentAgreement, tutorAgreement, otherAgreement),
                user);

        assertThat(filtered).containsExactly(studentAgreement);
    }

    @Test
    void tutorActiveRoleSeesOnlyTutorAgreements() {
        ContractAgreement tutorAgreement = agreement(3L, "student@example.com", 2L, "tutor@example.com", "reviewer@example.com");
        ContractAgreement otherAgreement = agreement(4L, "other@example.com", 5L, "other-tutor@example.com", "staff@example.com");
        ContractUserPrincipal user = user(2L, "tutor@example.com", "TUTOR", "TUTOR");

        List<ContractAgreement> filtered = accessControl.filterAgreements(List.of(tutorAgreement, otherAgreement), user);

        assertThat(filtered).containsExactly(tutorAgreement);
    }

    @Test
    void staffActiveRoleSeesOnlyReviewedClassAgreementsAndAdminSeesAll() {
        ContractAgreement reviewed = agreement(1L, "student@example.com", 2L, "tutor@example.com", "staff@example.com");
        ContractAgreement notReviewed = agreement(3L, "other@example.com", 4L, "other-tutor@example.com", "other-staff@example.com");
        ContractUserPrincipal staff = user(9L, "staff@example.com", "STAFF", "STAFF");
        ContractUserPrincipal admin = user(10L, "admin@example.com", "ADMIN", "ADMIN");

        assertThat(accessControl.filterAgreements(List.of(reviewed, notReviewed), staff)).containsExactly(reviewed);
        assertThat(accessControl.filterAgreements(List.of(reviewed, notReviewed), admin)).containsExactly(reviewed, notReviewed);
    }

    @Test
    void signRequiresMatchingAuthenticatedActiveRoleAndParty() {
        ContractAgreement agreement = agreement(1L, "student@example.com", 2L, "tutor@example.com", "staff@example.com");
        ContractUserPrincipal tutor = user(2L, "tutor@example.com", "TUTOR", "TUTOR");
        ContractUserPrincipal studentTryingTutorAction = user(1L, "student@example.com", "STUDENT", "STUDENT", "TUTOR");

        accessControl.requireCanSign(agreement, "TUTOR", tutor);

        assertThatThrownBy(() -> accessControl.requireCanSign(agreement, "TUTOR", studentTryingTutorAction))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("403");
    }

    @Test
    void paymentSubmittedRequiresAgreementStudent() {
        ContractAgreement agreement = agreement(1L, "student@example.com", 2L, "tutor@example.com", "staff@example.com");
        ContractUserPrincipal student = user(1L, "student@example.com", "STUDENT", "STUDENT");
        ContractUserPrincipal otherStudent = user(3L, "other-student@example.com", "STUDENT", "STUDENT");
        ContractUserPrincipal tutor = user(2L, "tutor@example.com", "TUTOR", "TUTOR");

        accessControl.requireCanSubmitPayment(agreement, student);

        assertThatThrownBy(() -> accessControl.requireCanSubmitPayment(agreement, otherStudent))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("403");
        assertThatThrownBy(() -> accessControl.requireCanSubmitPayment(agreement, tutor))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("403");
    }

    @Test
    void initiateAgreementRequiresAuthenticatedTutorParty() {
        ContractUserPrincipal tutor = user(2L, "tutor@example.com", "TUTOR", "TUTOR");
        ContractUserPrincipal otherTutor = user(3L, "other@example.com", "TUTOR", "TUTOR");
        ContractUserPrincipal student = user(2L, "tutor@example.com", "STUDENT", "STUDENT", "TUTOR");
        var seed = new ContractAccessControl.ContractAgreementSeed(2L, "tutor@example.com");

        accessControl.requireCanInitiateAgreement(seed, tutor);

        assertThatThrownBy(() -> accessControl.requireCanInitiateAgreement(seed, otherTutor))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("403");
        assertThatThrownBy(() -> accessControl.requireCanInitiateAgreement(seed, student))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("403");
    }

    @Test
    void onlyAdminCanManageAgreementLifecycle() {
        ContractAgreement agreement = agreement(1L, "student@example.com", 2L, "tutor@example.com", "staff@example.com");
        ContractUserPrincipal admin = user(10L, "admin@example.com", "ADMIN", "ADMIN");
        ContractUserPrincipal assignedStaff = user(9L, "staff@example.com", "STAFF", "STAFF");
        ContractUserPrincipal otherStaff = user(8L, "other-staff@example.com", "STAFF", "STAFF");

        accessControl.requireCanManageAgreementLifecycle(agreement, admin);

        assertThatThrownBy(() -> accessControl.requireCanManageAgreementLifecycle(agreement, assignedStaff))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("403");
        assertThatThrownBy(() -> accessControl.requireCanManageAgreementLifecycle(agreement, otherStaff))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("403");
    }

    @Test
    void assignedStaffCanStillManageSettlementAndResolveDisputeScope() {
        ContractAgreement agreement = agreement(1L, "student@example.com", 2L, "tutor@example.com", "staff@example.com");
        ContractUserPrincipal assignedStaff = user(9L, "staff@example.com", "STAFF", "STAFF");
        ContractUserPrincipal otherStaff = user(8L, "other-staff@example.com", "STAFF", "STAFF");

        accessControl.requireCanManageSettlement(agreement, assignedStaff);

        assertThatThrownBy(() -> accessControl.requireCanManageSettlement(agreement, otherStaff))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("403");
    }

    @Test
    void manualOutcomeProposalIsRestrictedToAssignedStaffOrAdmin() {
        ContractAgreement agreement = agreement(1L, "student@example.com", 2L, "tutor@example.com", "staff@example.com");
        accessControl.requireCanManuallyProposeSettlement(agreement, user(10L, "admin@example.com", "ADMIN", "ADMIN"));
        accessControl.requireCanManuallyProposeSettlement(agreement, user(9L, "staff@example.com", "STAFF", "STAFF"));

        assertThatThrownBy(() -> accessControl.requireCanManuallyProposeSettlement(
                agreement, user(2L, "tutor@example.com", "TUTOR", "TUTOR")))
                .isInstanceOf(ResponseStatusException.class).hasMessageContaining("403");
        assertThatThrownBy(() -> accessControl.requireCanManuallyProposeSettlement(
                agreement, user(8L, "other-staff@example.com", "STAFF", "STAFF")))
                .isInstanceOf(ResponseStatusException.class).hasMessageContaining("403");
    }

    @Test
    void onlyAdminCanViewPlatformWideFinancialData() {
        ContractUserPrincipal admin = user(10L, "admin@example.com", "ADMIN", "ADMIN");
        ContractUserPrincipal staff = user(9L, "staff@example.com", "STAFF", "STAFF");
        ContractUserPrincipal student = user(1L, "student@example.com", "STUDENT", "STUDENT");
        ContractUserPrincipal tutor = user(2L, "tutor@example.com", "TUTOR", "TUTOR");

        accessControl.requireCanViewPlatformFinancials(admin);
        assertThat(accessControl.canViewAllTransactions(admin)).isTrue();

        assertThatThrownBy(() -> accessControl.requireCanViewPlatformFinancials(staff))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("403");
        assertThatThrownBy(() -> accessControl.requireCanViewPlatformFinancials(student))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("403");
        assertThatThrownBy(() -> accessControl.requireCanViewPlatformFinancials(tutor))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("403");
    }

    @Test
    void staffCannotFallBackToPersonalTransactionListing() {
        ContractUserPrincipal staff = user(9L, "staff@example.com", "STAFF", "STAFF");
        ContractUserPrincipal student = user(1L, "student@example.com", "STUDENT", "STUDENT");
        ContractUserPrincipal tutor = user(2L, "tutor@example.com", "TUTOR", "TUTOR");

        accessControl.requireCanViewOwnTransactions(student);
        accessControl.requireCanViewOwnTransactions(tutor);

        assertThatThrownBy(() -> accessControl.requireCanViewOwnTransactions(staff))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("403");
    }

    @Test
    void onlyStudentCanOpenDisputeForOwnAgreement() {
        ContractAgreement agreement = agreement(1L, "student@example.com", 2L, "tutor@example.com", "staff@example.com");
        ContractUserPrincipal student = user(1L, "student@example.com", "STUDENT", "STUDENT");
        ContractUserPrincipal tutor = user(2L, "tutor@example.com", "TUTOR", "TUTOR");
        ContractUserPrincipal otherTutor = user(3L, "other-tutor@example.com", "TUTOR", "TUTOR");

        accessControl.requireCanOpenDispute(agreement, student);

        assertThatThrownBy(() -> accessControl.requireCanOpenDispute(agreement, tutor))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("403");

        assertThatThrownBy(() -> accessControl.requireCanOpenDispute(agreement, otherTutor))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("403");
    }

    @Test
    void tutorSeesStudentComplaintButStudentCannotSeeTutorPrivateComplaint() {
        ContractAgreement agreement = agreement(1L, "student@example.com", 2L, "tutor@example.com", "staff@example.com");
        ContractUserPrincipal student = user(1L, "student@example.com", "STUDENT", "STUDENT");
        ContractUserPrincipal tutor = user(2L, "tutor@example.com", "TUTOR", "TUTOR");
        Dispute studentComplaint = dispute(agreement, "STUDENT", 1L);
        Dispute tutorComplaint = dispute(agreement, "TUTOR", 2L);

        assertThat(accessControl.canViewDispute(studentComplaint, tutor)).isTrue();
        assertThat(accessControl.canViewDispute(studentComplaint, student)).isTrue();
        assertThat(accessControl.canViewDispute(tutorComplaint, tutor)).isTrue();
        assertThat(accessControl.canViewDispute(tutorComplaint, student)).isFalse();
        assertThat(accessControl.filterDisputes(List.of(studentComplaint, tutorComplaint), student))
                .containsExactly(studentComplaint);
    }

    @Test
    void adminAndAssignedStaffCanViewDisputeDetailButUnassignedStaffCannot() {
        ContractAgreement agreement = agreement(
                1L,
                "student@example.com",
                2L,
                "tutor@example.com",
                "staff@example.com"
        );
        Dispute dispute = dispute(agreement, "STUDENT", 1L);
        ContractUserPrincipal admin = user(10L, "admin@example.com", "ADMIN", "ADMIN");
        ContractUserPrincipal assignedStaff = user(9L, "staff@example.com", "STAFF", "STAFF");
        ContractUserPrincipal unassignedStaff = user(8L, "other-staff@example.com", "STAFF", "STAFF");

        assertThat(accessControl.canViewDispute(dispute, admin)).isTrue();
        assertThat(accessControl.canViewDispute(dispute, assignedStaff)).isTrue();
        assertThat(accessControl.canViewDispute(dispute, unassignedStaff)).isFalse();
    }

    private ContractUserPrincipal user(Long userId, String email, String activeRole, String... roles) {
        return new ContractUserPrincipal(userId, email, activeRole, List.of(roles));
    }

    private ContractAgreement agreement(Long studentId, String studentEmail, Long tutorId, String tutorEmail, String reviewerEmail) {
        return ContractAgreement.builder()
                .id(UUID.randomUUID())
                .studentId(studentId)
                .studentEmail(studentEmail)
                .tutorId(tutorId)
                .tutorEmail(tutorEmail)
                .classroomReviewerEmail(reviewerEmail)
                .build();
    }

    private Dispute dispute(ContractAgreement agreement, String complainantRole, Long complainantId) {
        SessionSettlement settlement = SessionSettlement.create(
                agreement,
                1L,
                "0x" + "a".repeat(64),
                SettlementOutcome.BOTH_PRESENT,
                BigInteger.valueOf(600_000),
                "0x" + "b".repeat(64));
        return Dispute.builder()
                .id(UUID.randomUUID())
                .settlement(settlement)
                .type("STUDENT".equals(complainantRole) ? "TUTOR_FRAUD" : "STUDENT_MISCONDUCT")
                .reason("Attendance complaint")
                .complainantId(complainantId)
                .complainantRole(complainantRole)
                .submittedAt(Instant.now())
                .status(DisputeStatus.OPEN)
                .build();
    }
}
