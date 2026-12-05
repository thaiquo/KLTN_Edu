package iuh.fit.contract_service.api;

import iuh.fit.contract_service.config.security.ContractAccessControl;
import iuh.fit.contract_service.config.security.ContractUserPrincipal;
import iuh.fit.contract_service.config.security.CurrentUserContext;
import iuh.fit.contract_service.command.BlockchainTransactionIntentResult;
import iuh.fit.contract_service.entity.ContractAgreement;
import iuh.fit.contract_service.entity.SessionSettlement;
import iuh.fit.contract_service.entity.TerminationItem;
import iuh.fit.contract_service.enums.BlockchainTransactionStatus;
import iuh.fit.contract_service.enums.ContractAgreementStatus;
import iuh.fit.contract_service.enums.SettlementOutcome;
import iuh.fit.contract_service.enums.SettlementStatus;
import iuh.fit.contract_service.repository.*;
import iuh.fit.contract_service.service.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigInteger;
import java.time.OffsetDateTime;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.doThrow;

@ExtendWith(MockitoExtension.class)
class AdminFinancialMonitoringControllerTest {

    @Mock private ContractAgreementRepository agreementRepository;
    @Mock private SessionSettlementRepository settlementRepository;
    @Mock private BlockchainTransactionRepository transactionRepository;
    @Mock private DisputeRepository disputeRepository;
    @Mock private DisputeEvidenceRepository disputeEvidenceRepository;
    @Mock private DisputeWorkflowService disputeWorkflowService;
    @Mock private SessionSettlementWorkflowService settlementWorkflowService;
    @Mock private AgreementLifecycleWorkflowService lifecycleWorkflowService;
    @Mock private NotificationDispatcher notificationDispatcher;
    @Mock private ContractSignatureService signatureService;
    @Mock private AgreementFundingWorkflowService fundingWorkflowService;
    @Mock private AgreementRegistrationWorkflowService registrationWorkflowService;
    @Mock private EscrowPaymentRepository escrowPaymentRepository;
    @Mock private ProcessedEventRepository processedEventRepository;
    @Mock private TerminationItemRepository terminationItemRepository;
    @Mock private ContractAcceptanceRepository acceptanceRepository;
    @Mock private LearningServiceDispatcher learningServiceDispatcher;
    @Mock private CurrentUserContext currentUserContext;
    @Mock private ContractAccessControl accessControl;
    @Mock private org.springframework.beans.factory.ObjectProvider<iuh.fit.contract_service.blockchain.EduConnectEscrowReadGateway> blockchainGateway;
    @Mock private org.springframework.beans.factory.ObjectProvider<BlockchainEventIngestionService> blockchainEventIngestionService;
    @Mock private OperationalFundingPolicy operationalFundingPolicy;
    @Mock private TutorAttendanceSignalService tutorAttendanceSignalService;
    @Mock private TerminationSignals terminationSignals;

    private ContractManagementController controller;

    @BeforeEach
    void setUp() {
        controller = new ContractManagementController(
                agreementRepository,
                settlementRepository,
                transactionRepository,
                disputeRepository,
                disputeEvidenceRepository,
                disputeWorkflowService,
                settlementWorkflowService,
                lifecycleWorkflowService,
                notificationDispatcher,
                signatureService,
                fundingWorkflowService,
                registrationWorkflowService,
                escrowPaymentRepository,
                processedEventRepository,
                terminationItemRepository,
                acceptanceRepository,
                learningServiceDispatcher,
                currentUserContext,
                accessControl,
                blockchainGateway,
                blockchainEventIngestionService,
                operationalFundingPolicy, org.mockito.Mockito.mock(iuh.fit.contract_service.service.TerminationService.class),
                org.mockito.Mockito.mock(iuh.fit.contract_service.service.ContractSourceSnapshotClient.class),
                null, null, tutorAttendanceSignalService, terminationSignals
        );
        org.mockito.Mockito.lenient().when(terminationItemRepository.findAll()).thenReturn(List.of());
    }

    @Test
    void getAdminFinancialOverview_rejectsUnauthorizedUser() {
        ContractUserPrincipal student = new ContractUserPrincipal(1L, "student@test.com", "STUDENT", List.of("STUDENT"));
        when(currentUserContext.requireCurrentUser()).thenReturn(student);
        doThrow(new ResponseStatusException(org.springframework.http.HttpStatus.FORBIDDEN, "Only admin"))
                .when(accessControl).requireCanViewPlatformFinancials(student);

        assertThatThrownBy(() -> controller.getAdminFinancialOverview())
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("Only admin");
    }

    @Test
    void getAdminFinancialOverview_calculatesActiveAndSettledAmountsCorrectly() {
        ContractUserPrincipal admin = new ContractUserPrincipal(99L, "admin@test.com", "ADMIN", List.of("ADMIN"));
        when(currentUserContext.requireCurrentUser()).thenReturn(admin);

        UUID agreementId = UUID.randomUUID();
        ContractAgreement agreement = new ContractAgreement();
        agreement.setId(agreementId);
        agreement.setOnchainAgreementId("0x" + "a".repeat(64));
        agreement.setClassroomId(4L);
        agreement.setClassName("Vật lý 9");
        agreement.setStudentId(10L);
        agreement.setTutorId(20L);
        agreement.setStudentWallet("0x1111111111111111111111111111111111111111");
        agreement.setTutorWallet("0x2222222222222222222222222222222222222222");
        agreement.setStatus(ContractAgreementStatus.ACTIVE);
        agreement.setTotalAmountUsdcUnits(BigInteger.valueOf(4_800_000));
        agreement.setTokenDecimals((short) 6);
        agreement.setLegacyExcluded(false);
        agreement.setPlatformWallet("0x10dd719B6a13e9d275990d706C2640ab6F1CA28e");
        agreement.setEscrowContractAddress("0x984bEc42561BBC9f63BEE4BA1469872cD369d3b3");
        agreement.setChainId(11155111L);

        UUID terminatedAgreementId = UUID.randomUUID();
        ContractAgreement terminatedAgreement = new ContractAgreement();
        terminatedAgreement.setId(terminatedAgreementId);
        terminatedAgreement.setOnchainAgreementId("0x" + "b".repeat(64));
        terminatedAgreement.setClassroomId(4L);
        terminatedAgreement.setStudentId(11L);
        terminatedAgreement.setTutorId(20L);
        terminatedAgreement.setStatus(ContractAgreementStatus.CANCELLED);
        terminatedAgreement.setTotalAmountUsdcUnits(BigInteger.valueOf(1_200_000));
        terminatedAgreement.setTokenDecimals((short) 6);
        terminatedAgreement.setLegacyExcluded(false);
        terminatedAgreement.setPlatformWallet("0x10dd719B6a13e9d275990d706C2640ab6F1CA28e");
        terminatedAgreement.setEscrowContractAddress("0x984bEc42561BBC9f63BEE4BA1469872cD369d3b3");
        terminatedAgreement.setChainId(11155111L);

        when(agreementRepository.findAll()).thenReturn(List.of(agreement, terminatedAgreement));
        when(operationalFundingPolicy.isFunded(agreement)).thenReturn(true);
        when(operationalFundingPolicy.isFunded(terminatedAgreement)).thenReturn(true);

        SessionSettlement s1 = SessionSettlement.create(
                agreement, 1L, "0xsession1", SettlementOutcome.BOTH_PRESENT, BigInteger.valueOf(600_000), "0xevidence"
        );
        s1.recordDistribution(BigInteger.valueOf(510_000), BigInteger.valueOf(90_000), BigInteger.ZERO);
        s1.markSettled("0xfinalize");

        when(settlementRepository.findByAgreementId(agreementId)).thenReturn(List.of(s1));
        when(settlementRepository.findByAgreementId(terminatedAgreementId)).thenReturn(List.of());
        TerminationItem terminationItem = new TerminationItem();
        terminationItem.setAgreementId(terminatedAgreementId);
        terminationItem.setStatus("COMPLETED");
        terminationItem.setRefundedUnits(BigInteger.valueOf(1_200_000));
        when(terminationItemRepository.findAll()).thenReturn(List.of(terminationItem));

        ResponseEntity<ContractManagementController.AdminFinancialOverviewDto> response = controller.getAdminFinancialOverview();
        assertThat(response.getStatusCode().is2xxSuccessful()).isTrue();
        ContractManagementController.AdminFinancialOverviewDto dto = response.getBody();
        assertThat(dto).isNotNull();
        assertThat(dto.totalEscrowFundedUsdc()).isEqualTo(6.0);
        assertThat(dto.totalTutorPaidUsdc()).isEqualTo(0.51);
        assertThat(dto.totalPlatformFeeUsdc()).isEqualTo(0.09);
        assertThat(dto.totalStudentRefundedUsdc()).isEqualTo(1.2);
        assertThat(dto.totalSessionRefundedUsdc()).isZero();
        assertThat(dto.totalTerminationRefundedUsdc()).isEqualTo(1.2);
        assertThat(dto.totalEscrowLockedUsdc()).isEqualTo(4.2);
        assertThat(dto.totalActiveAgreements()).isEqualTo(1);
        assertThat(dto.totalSettledSessions()).isEqualTo(1);
        assertThat(dto.totalCompletedTerminationItems()).isEqualTo(1);
    }

    @Test
    void listAdminSettlements_returnsPagedSettlements() {
        ContractUserPrincipal admin = new ContractUserPrincipal(99L, "admin@test.com", "ADMIN", List.of("ADMIN"));
        when(currentUserContext.requireCurrentUser()).thenReturn(admin);

        ContractAgreement agreement = new ContractAgreement();
        agreement.setId(UUID.randomUUID());
        agreement.setClassName("Vật lý 9");
        agreement.setClassroomId(4L);
        agreement.setStudentName("Học viên Nguyễn Văn A");
        agreement.setTutorName("Gia sư Trần Thị B");
        agreement.setTokenDecimals((short) 6);

        SessionSettlement s1 = SessionSettlement.create(
                agreement, 1L, "0xsession1", SettlementOutcome.BOTH_PRESENT, BigInteger.valueOf(600_000), "0xevidence"
        );
        s1.recordDistribution(BigInteger.valueOf(510_000), BigInteger.valueOf(90_000), BigInteger.ZERO);
        s1.markSettled("0xfinalize");

        when(settlementRepository.findAll(
                org.mockito.ArgumentMatchers.any(org.springframework.data.jpa.domain.Specification.class),
                org.mockito.ArgumentMatchers.any(org.springframework.data.domain.Pageable.class)))
                .thenReturn(new org.springframework.data.domain.PageImpl<>(List.of(s1), PageRequest.of(0, 10), 1));

        var response = controller.listAdminSettlements("ALL", null, null, PageRequest.of(0, 10));
        assertThat(response.getStatusCode().is2xxSuccessful()).isTrue();
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().getTotalElements()).isEqualTo(1);
        assertThat(response.getBody().getContent().get(0).tutorAmountUsdc()).isEqualTo(0.51);
        assertThat(response.getBody().getContent().get(0).platformAmountUsdc()).isEqualTo(0.09);
        assertThat(response.getBody().getContent().get(0).finalizeTxHash()).isEqualTo("0xfinalize");
    }

    @Test
    void internalAutoProposeCreatesIndependentSettlementForEachStudentInSameClass() {
        ContractAgreement first = activeAgreement(4L, 10L);
        ContractAgreement second = activeAgreement(4L, 11L);
        when(agreementRepository.findAll()).thenReturn(List.of(first, second));
        when(operationalFundingPolicy.isFunded(first)).thenReturn(true);
        when(operationalFundingPolicy.isFunded(second)).thenReturn(true);
        when(settlementRepository.findByAgreementIdAndSessionId(first.getId(), 27L)).thenReturn(Optional.empty());
        when(settlementRepository.findByAgreementIdAndSessionId(second.getId(), 27L)).thenReturn(Optional.empty());
        when(settlementWorkflowService.initiateSessionProposal(
                eq(first.getId()), eq(27L), eq(SettlementOutcome.BOTH_PRESENT), org.mockito.ArgumentMatchers.anyString()))
                .thenReturn(new BlockchainTransactionIntentResult(
                        UUID.randomUUID(), "first", BlockchainTransactionStatus.CREATED, true));
        when(settlementWorkflowService.initiateSessionProposal(
                eq(second.getId()), eq(27L), eq(SettlementOutcome.STUDENT_ABSENT_TUTOR_PRESENT), org.mockito.ArgumentMatchers.anyString()))
                .thenReturn(new BlockchainTransactionIntentResult(
                        UUID.randomUUID(), "second", BlockchainTransactionStatus.CREATED, true));

        var body = new ContractManagementController.InternalAutoProposeRequest(List.of(
                new ContractManagementController.StudentAttendanceOutcome(10L, "BOTH_PRESENT"),
                new ContractManagementController.StudentAttendanceOutcome(11L, "STUDENT_ABSENT_TUTOR_PRESENT")));

        ResponseEntity<?> response = controller.internalAutoProposeSettlement(4L, 27L, body);

        assertThat(response.getStatusCode().is2xxSuccessful()).isTrue();
        @SuppressWarnings("unchecked")
        Map<String, Object> responseBody = (Map<String, Object>) response.getBody();
        assertThat((List<?>) responseBody.get("proposals")).hasSize(2);
        verify(settlementWorkflowService).initiateSessionProposal(
                eq(first.getId()), eq(27L), eq(SettlementOutcome.BOTH_PRESENT), org.mockito.ArgumentMatchers.anyString());
        verify(settlementWorkflowService).initiateSessionProposal(
                eq(second.getId()), eq(27L), eq(SettlementOutcome.STUDENT_ABSENT_TUTOR_PRESENT), org.mockito.ArgumentMatchers.anyString());
    }

    @Test
    void internalAutoProposeForwardsImmutableTutorAttendanceSnapshotWithoutInferringSequenceFromSessionId() {
        when(agreementRepository.findAll()).thenReturn(List.of());
        OffsetDateTime finalizedAt = OffsetDateTime.parse("2026-10-28T08:00:00Z");
        OffsetDateTime nextStart = OffsetDateTime.parse("2026-10-29T08:00:00Z");
        var body = new ContractManagementController.InternalAutoProposeRequest(
                List.of(), 501L, 7, "TUTOR_ABSENT", finalizedAt,
                "ATTENDANCE:4:7:v1", 8, nextStart);

        ResponseEntity<?> response = controller.internalAutoProposeSettlement(4L, 501L, body);

        assertThat(response.getStatusCode().is2xxSuccessful()).isTrue();
        verify(tutorAttendanceSignalService).ingest(
                4L, 501L, 7, "TUTOR_ABSENT", finalizedAt,
                "ATTENDANCE:4:7:v1", 8, nextStart);
        verify(terminationSignals).detectForClassroom(4L, 8, nextStart);
    }

    @Test
    void internalAutoProposeDoesNotAcknowledgeStudentWithoutFundedAgreement() {
        when(agreementRepository.findAll()).thenReturn(List.of());
        var body = new ContractManagementController.InternalAutoProposeRequest(List.of(
                new ContractManagementController.StudentAttendanceOutcome(10L, "BOTH_PRESENT")));

        ResponseEntity<?> response = controller.internalAutoProposeSettlement(4L, 8L, body);

        @SuppressWarnings("unchecked")
        Map<String, Object> result = (Map<String, Object>) response.getBody();
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> proposals = (List<Map<String, Object>>) result.get("proposals");
        assertThat(proposals).hasSize(1);
        assertThat(proposals.get(0)).containsKey("error").containsEntry("studentId", 10L);
    }

    @Test
    void internalAutoProposeKeepsFundedStudentIndependentWhileAnotherFundingIsPending() {
        ContractAgreement funded = activeAgreement(4L, 10L);
        ContractAgreement pending = activeAgreement(4L, 11L);
        pending.setStatus(ContractAgreementStatus.WAITING_PAYMENT);
        when(agreementRepository.findAll()).thenReturn(List.of(funded, pending));
        when(operationalFundingPolicy.isFunded(funded)).thenReturn(true);
        when(settlementRepository.findByAgreementIdAndSessionId(funded.getId(), 8L)).thenReturn(Optional.empty());
        when(settlementWorkflowService.initiateSessionProposal(
                eq(funded.getId()), eq(8L), eq(SettlementOutcome.BOTH_PRESENT), org.mockito.ArgumentMatchers.anyString()))
                .thenReturn(new BlockchainTransactionIntentResult(
                        UUID.randomUUID(), "funded", BlockchainTransactionStatus.CREATED, true));
        var body = new ContractManagementController.InternalAutoProposeRequest(List.of(
                new ContractManagementController.StudentAttendanceOutcome(10L, "BOTH_PRESENT"),
                new ContractManagementController.StudentAttendanceOutcome(11L, "BOTH_PRESENT")));

        ResponseEntity<?> response = controller.internalAutoProposeSettlement(4L, 8L, body);

        @SuppressWarnings("unchecked")
        Map<String, Object> result = (Map<String, Object>) response.getBody();
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> proposals = (List<Map<String, Object>>) result.get("proposals");
        assertThat(proposals).hasSize(2);
        assertThat(proposals).anySatisfy(item -> assertThat(item).containsEntry("studentId", 10L).containsKey("status"));
        assertThat(proposals).anySatisfy(item -> assertThat(item).containsEntry("studentId", 11L).containsKey("error"));
    }

    @Test
    void internalAutoProposeAcknowledgesSessionAfterConfirmedCancellationCutoff() {
        ContractAgreement cancelled = activeAgreement(4L, 10L);
        cancelled.setStatus(ContractAgreementStatus.CANCELLED);
        cancelled.setTerminationCutoffSession(1);
        when(agreementRepository.findAll()).thenReturn(List.of(cancelled));
        var body = new ContractManagementController.InternalAutoProposeRequest(List.of(
                new ContractManagementController.StudentAttendanceOutcome(10L, "BOTH_PRESENT")));

        ResponseEntity<?> response = controller.internalAutoProposeSettlement(4L, 2L, body);

        @SuppressWarnings("unchecked")
        Map<String, Object> result = (Map<String, Object>) response.getBody();
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> proposals = (List<Map<String, Object>>) result.get("proposals");
        assertThat(proposals).hasSize(1);
        assertThat(proposals.get(0)).containsEntry("studentId", 10L)
                .containsEntry("status", "ALREADY_ACCOUNTED_FOR").doesNotContainKey("error");
    }

    private ContractAgreement activeAgreement(Long classroomId, Long studentId) {
        ContractAgreement agreement = new ContractAgreement();
        agreement.setId(UUID.randomUUID());
        agreement.setClassroomId(classroomId);
        agreement.setStudentId(studentId);
        agreement.setTutorId(20L);
        agreement.setStudentEmail("student" + studentId + "@test.com");
        agreement.setTutorEmail("tutor@test.com");
        agreement.setStatus(ContractAgreementStatus.ACTIVE);
        return agreement;
    }
}
