package iuh.fit.contract_service.api;

import iuh.fit.contract_service.command.BlockchainTransactionIntentResult;
import iuh.fit.contract_service.config.security.ContractAccessControl;
import iuh.fit.contract_service.config.security.ContractUserPrincipal;
import iuh.fit.contract_service.config.security.CurrentUserContext;
import iuh.fit.contract_service.entity.ContractAgreement;
import iuh.fit.contract_service.entity.EscrowPayment;
import iuh.fit.contract_service.entity.SessionSettlement;
import iuh.fit.contract_service.entity.BlockchainTransaction;
import iuh.fit.contract_service.entity.Dispute;
import iuh.fit.contract_service.entity.DisputeEvidence;
import iuh.fit.contract_service.entity.TerminationCase;
import iuh.fit.contract_service.entity.TerminationItem;
import iuh.fit.contract_service.enums.ContractAgreementStatus;
import iuh.fit.contract_service.enums.BlockchainTransactionStatus;
import iuh.fit.contract_service.enums.DisputeStatus;
import iuh.fit.contract_service.enums.SettlementOutcome;
import iuh.fit.contract_service.enums.SettlementStatus;
import iuh.fit.contract_service.entity.ContractAcceptance;
import iuh.fit.contract_service.repository.ContractAcceptanceRepository;
import iuh.fit.contract_service.repository.ContractAgreementRepository;
import iuh.fit.contract_service.repository.SessionSettlementRepository;
import iuh.fit.contract_service.repository.BlockchainTransactionRepository;
import iuh.fit.contract_service.repository.DisputeRepository;
import iuh.fit.contract_service.repository.DisputeEvidenceRepository;
import iuh.fit.contract_service.repository.ProcessedEventRepository;
import iuh.fit.contract_service.repository.TerminationItemRepository;
import iuh.fit.contract_service.service.AgreementLifecycleWorkflowService;
import iuh.fit.contract_service.service.DisputeWorkflowService;
import iuh.fit.contract_service.service.SessionSettlementWorkflowService;
import iuh.fit.contract_service.service.OperationalFundingPolicy;
import iuh.fit.contract_service.service.ContractTermsSnapshot;
import iuh.fit.contract_service.service.ContractTermsSnapshotService;
import iuh.fit.contract_service.service.BlockchainEventIngestionService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.bind.annotation.*;
import jakarta.servlet.http.HttpServletRequest;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.time.OffsetDateTime;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

/**
 * REST API for Contract/Escrow management.
 * Authorization (Admin sees all, Staff sees own classroom, Student/Tutor see own)
 * is derived from the authenticated cookie JWT and agreement ownership.
 */
@RestController
@RequestMapping("/api/contracts")
public class ContractManagementController {
    private static final Logger log = LoggerFactory.getLogger(ContractManagementController.class);

    private final ContractAgreementRepository agreementRepository;
    private final SessionSettlementRepository settlementRepository;
    private final BlockchainTransactionRepository transactionRepository;
    private final DisputeRepository disputeRepository;
    private final DisputeEvidenceRepository disputeEvidenceRepository;
    private final DisputeWorkflowService disputeWorkflowService;
    private final SessionSettlementWorkflowService settlementWorkflowService;
    private final AgreementLifecycleWorkflowService lifecycleWorkflowService;
    private final iuh.fit.contract_service.service.NotificationDispatcher notificationDispatcher;
    private final iuh.fit.contract_service.service.ContractSignatureService signatureService;
    private final iuh.fit.contract_service.service.AgreementFundingWorkflowService fundingWorkflowService;
    private final iuh.fit.contract_service.service.AgreementRegistrationWorkflowService registrationWorkflowService;
    private final iuh.fit.contract_service.repository.EscrowPaymentRepository escrowPaymentRepository;
    private final ProcessedEventRepository processedEventRepository;
    private final TerminationItemRepository terminationItemRepository;
    private final ContractAcceptanceRepository acceptanceRepository;
    private final iuh.fit.contract_service.service.LearningServiceDispatcher learningServiceDispatcher;
    private final CurrentUserContext currentUserContext;
    private final ContractAccessControl accessControl;
    private final OperationalFundingPolicy operationalFundingPolicy;
    private final iuh.fit.contract_service.service.TerminationService terminationService;
    private final org.springframework.beans.factory.ObjectProvider<iuh.fit.contract_service.blockchain.EduConnectEscrowReadGateway> blockchainGateway;
    private final ObjectProvider<BlockchainEventIngestionService> blockchainEventIngestionService;
    private final iuh.fit.contract_service.service.ContractSourceSnapshotClient sourceSnapshotClient;
    private final iuh.fit.contract_service.repository.AgreementTrialRepository agreementTrialRepository;
    private final iuh.fit.contract_service.config.EscrowTrialProperties escrowTrialProperties;
    private final iuh.fit.contract_service.service.TutorAttendanceSignalService tutorAttendanceSignalService;
    private final iuh.fit.contract_service.service.TerminationSignals terminationSignals;

    public ContractManagementController(
            ContractAgreementRepository agreementRepository,
            SessionSettlementRepository settlementRepository,
            BlockchainTransactionRepository transactionRepository,
            DisputeRepository disputeRepository,
            DisputeEvidenceRepository disputeEvidenceRepository,
            DisputeWorkflowService disputeWorkflowService,
            SessionSettlementWorkflowService settlementWorkflowService,
            AgreementLifecycleWorkflowService lifecycleWorkflowService,
            iuh.fit.contract_service.service.NotificationDispatcher notificationDispatcher,
            iuh.fit.contract_service.service.ContractSignatureService signatureService,
            iuh.fit.contract_service.service.AgreementFundingWorkflowService fundingWorkflowService,
            iuh.fit.contract_service.service.AgreementRegistrationWorkflowService registrationWorkflowService,
            iuh.fit.contract_service.repository.EscrowPaymentRepository escrowPaymentRepository,
            ProcessedEventRepository processedEventRepository,
            TerminationItemRepository terminationItemRepository,
            ContractAcceptanceRepository acceptanceRepository,
            iuh.fit.contract_service.service.LearningServiceDispatcher learningServiceDispatcher,
            CurrentUserContext currentUserContext,
            ContractAccessControl accessControl,
            org.springframework.beans.factory.ObjectProvider<iuh.fit.contract_service.blockchain.EduConnectEscrowReadGateway> blockchainGateway,
            ObjectProvider<BlockchainEventIngestionService> blockchainEventIngestionService,
            OperationalFundingPolicy operationalFundingPolicy,
            iuh.fit.contract_service.service.TerminationService terminationService,
            iuh.fit.contract_service.service.ContractSourceSnapshotClient sourceSnapshotClient) {
        this(agreementRepository, settlementRepository, transactionRepository, disputeRepository,
                disputeEvidenceRepository, disputeWorkflowService, settlementWorkflowService, lifecycleWorkflowService,
                notificationDispatcher, signatureService, fundingWorkflowService, registrationWorkflowService,
                escrowPaymentRepository, processedEventRepository, terminationItemRepository, acceptanceRepository,
                learningServiceDispatcher, currentUserContext, accessControl, blockchainGateway,
                blockchainEventIngestionService, operationalFundingPolicy, terminationService, sourceSnapshotClient,
                null, null, null, null);
    }

    public ContractManagementController(
            ContractAgreementRepository agreementRepository,
            SessionSettlementRepository settlementRepository,
            BlockchainTransactionRepository transactionRepository,
            DisputeRepository disputeRepository,
            DisputeEvidenceRepository disputeEvidenceRepository,
            DisputeWorkflowService disputeWorkflowService,
            SessionSettlementWorkflowService settlementWorkflowService,
            AgreementLifecycleWorkflowService lifecycleWorkflowService,
            iuh.fit.contract_service.service.NotificationDispatcher notificationDispatcher,
            iuh.fit.contract_service.service.ContractSignatureService signatureService,
            iuh.fit.contract_service.service.AgreementFundingWorkflowService fundingWorkflowService,
            iuh.fit.contract_service.service.AgreementRegistrationWorkflowService registrationWorkflowService,
            iuh.fit.contract_service.repository.EscrowPaymentRepository escrowPaymentRepository,
            ProcessedEventRepository processedEventRepository,
            TerminationItemRepository terminationItemRepository,
            ContractAcceptanceRepository acceptanceRepository,
            iuh.fit.contract_service.service.LearningServiceDispatcher learningServiceDispatcher,
            CurrentUserContext currentUserContext,
            ContractAccessControl accessControl,
            org.springframework.beans.factory.ObjectProvider<iuh.fit.contract_service.blockchain.EduConnectEscrowReadGateway> blockchainGateway,
            ObjectProvider<BlockchainEventIngestionService> blockchainEventIngestionService,
            OperationalFundingPolicy operationalFundingPolicy,
            iuh.fit.contract_service.service.TerminationService terminationService,
            iuh.fit.contract_service.service.ContractSourceSnapshotClient sourceSnapshotClient,
            iuh.fit.contract_service.repository.AgreementTrialRepository agreementTrialRepository,
            iuh.fit.contract_service.config.EscrowTrialProperties escrowTrialProperties) {
        this(agreementRepository, settlementRepository, transactionRepository, disputeRepository,
                disputeEvidenceRepository, disputeWorkflowService, settlementWorkflowService, lifecycleWorkflowService,
                notificationDispatcher, signatureService, fundingWorkflowService, registrationWorkflowService,
                escrowPaymentRepository, processedEventRepository, terminationItemRepository, acceptanceRepository,
                learningServiceDispatcher, currentUserContext, accessControl, blockchainGateway,
                blockchainEventIngestionService, operationalFundingPolicy, terminationService, sourceSnapshotClient,
                agreementTrialRepository, escrowTrialProperties, null, null);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public ContractManagementController(
            ContractAgreementRepository agreementRepository,
            SessionSettlementRepository settlementRepository,
            BlockchainTransactionRepository transactionRepository,
            DisputeRepository disputeRepository,
            DisputeEvidenceRepository disputeEvidenceRepository,
            DisputeWorkflowService disputeWorkflowService,
            SessionSettlementWorkflowService settlementWorkflowService,
            AgreementLifecycleWorkflowService lifecycleWorkflowService,
            iuh.fit.contract_service.service.NotificationDispatcher notificationDispatcher,
            iuh.fit.contract_service.service.ContractSignatureService signatureService,
            iuh.fit.contract_service.service.AgreementFundingWorkflowService fundingWorkflowService,
            iuh.fit.contract_service.service.AgreementRegistrationWorkflowService registrationWorkflowService,
            iuh.fit.contract_service.repository.EscrowPaymentRepository escrowPaymentRepository,
            ProcessedEventRepository processedEventRepository,
            TerminationItemRepository terminationItemRepository,
            ContractAcceptanceRepository acceptanceRepository,
            iuh.fit.contract_service.service.LearningServiceDispatcher learningServiceDispatcher,
            CurrentUserContext currentUserContext,
            ContractAccessControl accessControl,
            org.springframework.beans.factory.ObjectProvider<iuh.fit.contract_service.blockchain.EduConnectEscrowReadGateway> blockchainGateway,
            ObjectProvider<BlockchainEventIngestionService> blockchainEventIngestionService,
            OperationalFundingPolicy operationalFundingPolicy,
            iuh.fit.contract_service.service.TerminationService terminationService,
            iuh.fit.contract_service.service.ContractSourceSnapshotClient sourceSnapshotClient,
            iuh.fit.contract_service.repository.AgreementTrialRepository agreementTrialRepository,
            iuh.fit.contract_service.config.EscrowTrialProperties escrowTrialProperties,
            iuh.fit.contract_service.service.TutorAttendanceSignalService tutorAttendanceSignalService,
            iuh.fit.contract_service.service.TerminationSignals terminationSignals) {
        this.agreementRepository = agreementRepository;
        this.settlementRepository = settlementRepository;
        this.transactionRepository = transactionRepository;
        this.disputeRepository = disputeRepository;
        this.disputeEvidenceRepository = disputeEvidenceRepository;
        this.disputeWorkflowService = disputeWorkflowService;
        this.settlementWorkflowService = settlementWorkflowService;
        this.lifecycleWorkflowService = lifecycleWorkflowService;
        this.notificationDispatcher = notificationDispatcher;
        this.signatureService = signatureService;
        this.fundingWorkflowService = fundingWorkflowService;
        this.registrationWorkflowService = registrationWorkflowService;
        this.escrowPaymentRepository = escrowPaymentRepository;
        this.processedEventRepository = processedEventRepository;
        this.terminationItemRepository = terminationItemRepository;
        this.acceptanceRepository = acceptanceRepository;
        this.learningServiceDispatcher = learningServiceDispatcher;
        this.currentUserContext = currentUserContext;
        this.accessControl = accessControl;
        this.blockchainGateway = blockchainGateway;
        this.blockchainEventIngestionService = blockchainEventIngestionService;
        this.operationalFundingPolicy = operationalFundingPolicy;
        this.terminationService = terminationService;
        this.sourceSnapshotClient = sourceSnapshotClient;
        this.agreementTrialRepository = agreementTrialRepository;
        this.escrowTrialProperties = escrowTrialProperties;
        this.tutorAttendanceSignalService = tutorAttendanceSignalService;
        this.terminationSignals = terminationSignals;
    }

    public record InitiateAgreementRequest(
            Long classroomId,
            String className,
            Long studentId,
            String studentName,
            String studentEmail,
            String studentPhone,
            String studentDateOfBirth,
            String studentAddress,
            Long tutorId,
            String tutorName,
            String tutorEmail,
            String tutorPhone,
            String tutorAddress,
            String studentWallet,
            String tutorWallet,
            BigDecimal pricePerSessionVnd,
            Integer totalSessions,
            String classroomReviewerEmail,
            String classDescription,
            String learningMode,
            String meetingPlatform,
            String meetingLink,
            String learningAddress,
            String courseStartDate,
            String courseEndDate,
            Integer durationPerSessionMinutes,
            List<ContractTermsSnapshot.ScheduleTerms> schedules,
            List<ContractTermsSnapshot.SyllabusTerms> syllabus,
            Boolean trialPolicyEnabled,
            Short trialPolicyVersion,
            Integer trialSessionSequence,
            Integer nextSessionSequence,
            OffsetDateTime trialSessionStartAt,
            OffsetDateTime nextSessionStartAt,
            OffsetDateTime initialTrialDeadline,
            String scheduleFingerprint
    ) {
        public InitiateAgreementRequest(
                Long classroomId, String className, Long studentId, String studentName,
                String studentEmail, String studentPhone, String studentDateOfBirth,
                String studentAddress, Long tutorId, String tutorName, String tutorEmail,
                String tutorPhone, String tutorAddress, String studentWallet, String tutorWallet,
                BigDecimal pricePerSessionVnd, Integer totalSessions, String classroomReviewerEmail,
                String classDescription, String learningMode, String meetingPlatform,
                String meetingLink, String learningAddress, String courseStartDate,
                String courseEndDate, Integer durationPerSessionMinutes,
                List<ContractTermsSnapshot.ScheduleTerms> schedules,
                List<ContractTermsSnapshot.SyllabusTerms> syllabus) {
            this(classroomId, className, studentId, studentName, studentEmail, studentPhone,
                    studentDateOfBirth, studentAddress, tutorId, tutorName, tutorEmail, tutorPhone,
                    tutorAddress, studentWallet, tutorWallet, pricePerSessionVnd, totalSessions,
                    classroomReviewerEmail, classDescription, learningMode, meetingPlatform,
                    meetingLink, learningAddress, courseStartDate, courseEndDate,
                    durationPerSessionMinutes, schedules, syllabus, null, null, null, null, null, null, null, null);
        }
    }

    public record SignAgreementRequest(
            String walletAddress,
            String signature
    ) {}

    public record ProposeSettlementRequest(
            Long sessionId,
            String outcome,
            String evidenceHash,
            String evidence
    ) {}

    public record OpenDisputeRequest(
            String reason,
            String evidenceHash,
            String evidenceObjectKey,
            String contentType,
            String sha256
    ) {}

    public record LifecycleReasonRequest(String reason) {}

    public record AcceptanceDto(
            String id,
            String agreementId,
            Long userId,
            String role,
            String walletAddress,
            String signature,
            String acceptedAt,
            String termsHash,
            Integer contractVersion
    ) {}

    @PostMapping("/agreements/initiate")
    @org.springframework.transaction.annotation.Transactional
    public ResponseEntity<AgreementDetailDto> initiateAgreement(
            @RequestBody InitiateAgreementRequest request) {

        ContractUserPrincipal currentUser = currentUserContext.requireCurrentUser();
        accessControl.requireCanInitiateAgreement(
                new ContractAccessControl.ContractAgreementSeed(request.tutorId(), request.tutorEmail()), currentUser);
        if (request.classroomId() != null && request.studentId() != null) {
            Optional<ContractAgreement> previous = agreementRepository.findByClassroomIdAndStudentIdAndContractVersion(
                    request.classroomId(), request.studentId(), 1);
            if (previous.isPresent()) {
                ContractAgreement existingAgreement = previous.get();
                if (!currentUser.matchesUserId(existingAgreement.getTutorId())) {
                    throw new ResponseStatusException(org.springframework.http.HttpStatus.FORBIDDEN,
                            "Agreement belongs to another tutor");
                }
                return ResponseEntity.ok(toAgreementDetail(existingAgreement));
            }
        }
        request = sourceSnapshotClient.resolve(request, currentUser);

        if (request.classroomId() == null || request.classroomId() <= 0
                || request.studentId() == null || request.studentId() <= 0
                || request.tutorId() == null || request.tutorId() <= 0
                || isBlank(request.className())
                || isBlank(request.studentEmail())
                || isBlank(request.tutorEmail())
                || isBlank(request.studentDateOfBirth())
                || isBlank(request.studentAddress())
                || isBlank(request.tutorAddress())
                || !isIsoDate(request.studentDateOfBirth())
                || request.studentAddress().trim().length() > 500
                || request.tutorAddress().trim().length() > 500
                || request.pricePerSessionVnd() == null || request.pricePerSessionVnd().signum() <= 0
                || request.totalSessions() == null || request.totalSessions() <= 0) {
            return ResponseEntity.badRequest().build();
        }

        terminationService.requireClassCanCreate(request.classroomId());
        // Return existing active/pending agreement if already initiated for this class and student
        Optional<ContractAgreement> existing = agreementRepository.findByClassroomIdAndStudentIdAndContractVersion(
                request.classroomId(), request.studentId(), 1);
        if (existing.isPresent()) {
            return ResponseEntity.ok(toAgreementDetail(existing.get()));
        }

        String studentName = !isBlank(request.studentName()) ? request.studentName() : request.studentEmail().split("@")[0];
        String tutorName = !isBlank(request.tutorName()) ? request.tutorName() : request.tutorEmail().split("@")[0];
        String studentPhone = request.studentPhone() != null ? request.studentPhone().trim() : "";
        String tutorPhone = request.tutorPhone() != null ? request.tutorPhone().trim() : "";

        String studentWallet = request.studentWallet();
        if (!usableWallet(studentWallet) || !usableWallet(request.tutorWallet())
                || studentWallet.equalsIgnoreCase(request.tutorWallet())) {
            throw new ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST,
                    "Student and tutor must provide distinct, non-zero wallets before agreement creation");
        }

        UUID agreementId = UUID.randomUUID();
        String onchainAgreementId = org.web3j.crypto.Hash.sha3String("AGREEMENT:" + agreementId);

        BigDecimal pricePerSessionVnd = request.pricePerSessionVnd();
        int totalSessions = request.totalSessions();
        BigDecimal totalPriceVnd = pricePerSessionVnd.multiply(BigDecimal.valueOf(totalSessions));
        BigDecimal vndPerUsdc = BigDecimal.valueOf(25000);

        // Convert to USDC units (6 decimals)
        BigInteger pricePerSessionUnits = pricePerSessionVnd.divide(vndPerUsdc, 6, java.math.RoundingMode.HALF_UP)
                .movePointRight(6).toBigIntegerExact();
        BigInteger totalAmountUnits = pricePerSessionUnits.multiply(BigInteger.valueOf(totalSessions));
        if (pricePerSessionUnits.signum() <= 0 || totalAmountUnits.bitLength() > 256) {
            throw new ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST, "Invalid USDC amount");
        }

        OffsetDateTime now = OffsetDateTime.now();

        iuh.fit.contract_service.blockchain.EduConnectEscrowReadGateway gateway =
                blockchainGateway != null ? blockchainGateway.getIfAvailable() : null;
        iuh.fit.contract_service.blockchain.BlockchainNetworkSnapshot network =
                gateway != null ? gateway.validateConfiguration() : null;
        if (network == null || network.tokenDecimals() != 6) {
            throw new ResponseStatusException(org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE,
                    "A validated USDC escrow deployment is required to create an agreement");
        }
        String platformWallet = network.platformWallet();
        long chainId = network.chainId().longValueExact();
        String escrowAddress = network.escrowAddress();
        String tokenAddress = network.tokenAddress();
        short tokenDecimals = (short) network.tokenDecimals();
        var snapshotService = new ContractTermsSnapshotService();
        String contractMeetingLink = "ONLINE".equalsIgnoreCase(request.learningMode())
                ? ContractTermsSnapshotService.PROTECTED_MEETING_LINK
                : request.meetingLink();

        boolean trialPolicyEnabled = escrowTrialProperties != null && escrowTrialProperties.enabled()
                && Boolean.TRUE.equals(request.trialPolicyEnabled());
        if (trialPolicyEnabled) {
            validateTrialPolicySnapshot(request);
        }

        ContractTermsSnapshot.TrialPolicyTerms trialTerms = null;
        String schemaVersion = ContractTermsSnapshotService.SCHEMA_VERSION_V5;
        if (trialPolicyEnabled) {
            trialTerms = new ContractTermsSnapshot.TrialPolicyTerms(
                    true,
                    request.trialPolicyVersion().intValue(),
                    request.trialSessionSequence(),
                    request.nextSessionSequence(),
                    request.trialSessionStartAt().toString(),
                    request.nextSessionStartAt() != null ? request.nextSessionStartAt().toString() : null,
                    request.initialTrialDeadline().toString(),
                    request.scheduleFingerprint(),
                    "serverReceivedAt < initialTrialDeadline",
                    "immutable after agreement signing starts in policy v1",
                    "confirmed before trialSessionStartAt",
                    true,
                    true,
                    "unused escrow after required settlements are final"
            );
        }

        String termsJson = snapshotService.serialize(new ContractTermsSnapshot(
                schemaVersion,
                new ContractTermsSnapshot.ClassroomTerms(request.className(), request.classDescription(),
                        request.learningMode(), request.meetingPlatform(), contractMeetingLink, request.learningAddress(),
                        request.courseStartDate(), request.courseEndDate(), request.durationPerSessionMinutes(),
                        request.schedules() == null ? List.of() : request.schedules(),
                        request.syllabus() == null ? List.of() : request.syllabus()),
                new ContractTermsSnapshot.PartiesTerms(
                        new ContractTermsSnapshot.PartyTerms(tutorName, request.tutorEmail(), tutorPhone,
                                request.tutorWallet().toLowerCase(Locale.ROOT), null, request.tutorAddress().trim()),
                        new ContractTermsSnapshot.PartyTerms(studentName, request.studentEmail(), studentPhone,
                                studentWallet.toLowerCase(Locale.ROOT), request.studentDateOfBirth().trim(),
                                request.studentAddress().trim())),
                new ContractTermsSnapshot.FinancialTerms(pricePerSessionVnd, totalPriceVnd, vndPerUsdc, "USDC", tokenDecimals,
                        pricePerSessionUnits.toString(), totalAmountUnits.toString(), totalSessions),
                new ContractTermsSnapshot.PlatformTerms(chainId, platformWallet, escrowAddress, tokenAddress),
                new ContractTermsSnapshot.EscrowPolicyTerms(24, 8500, 1500,
                        "24h dispute after proposal; BOTH_PRESENT=85/15/0; STUDENT_ABSENT_TUTOR_PRESENT=45/10/45; TUTOR_ABSENT=0/0/100; tutor-fraud dispute only for BOTH_PRESENT",
                        "Student termination requests open only after the signed schedule's first session end; earlier attendance remains uninterrupted"),
                trialTerms));
        String termsHash = snapshotService.hash(termsJson);

        ContractAgreement agreement = ContractAgreement.builder()
                .id(agreementId)
                .onchainAgreementId(onchainAgreementId)
                .classroomId(request.classroomId())
                .className(request.className())
                .studentId(request.studentId())
                .studentName(request.studentName())
                .studentEmail(request.studentEmail())
                .studentPhone(request.studentPhone())
                .tutorId(request.tutorId())
                .tutorName(request.tutorName())
                .tutorEmail(request.tutorEmail())
                .tutorPhone(request.tutorPhone())
                .classroomReviewerEmail(request.classroomReviewerEmail() != null
                        && !request.classroomReviewerEmail().isBlank()
                        ? request.classroomReviewerEmail().trim()
                        : null)
                .studentWallet(studentWallet.toLowerCase(Locale.ROOT))
                .tutorWallet(request.tutorWallet().toLowerCase(Locale.ROOT))
                .platformWallet(platformWallet)
                .chainId(chainId)
                .escrowContractAddress(escrowAddress)
                .tokenAddress(tokenAddress)
                .tokenSymbol("USDC")
                .tokenDecimals(tokenDecimals)
                .termsJson(termsJson)
                .termsHash(termsHash)
                .contractVersion(1)
                .totalPriceVnd(totalPriceVnd)
                .vndPerUsdc(vndPerUsdc)
                .totalAmountUsdcUnits(totalAmountUnits)
                .pricePerSessionUsdcUnits(pricePerSessionUnits)
                .totalSessions(totalSessions)
                .status(ContractAgreementStatus.PENDING_TUTOR_ACCEPTANCE)
                .createdAt(now)
                .updatedAt(now)
                .build();

        ContractAgreement saved = agreementRepository.save(agreement);

        if (trialPolicyEnabled && agreementTrialRepository != null) {
            var trial = new iuh.fit.contract_service.entity.AgreementTrial();
            trial.setAgreementId(saved.getId());
            trial.setPolicyVersion(request.trialPolicyVersion());
            trial.setTrialSessionSequence(request.trialSessionSequence());
            trial.setNextSessionSequence(request.nextSessionSequence());
            trial.setTrialSessionStartAt(request.trialSessionStartAt());
            trial.setTrialDeadline(request.initialTrialDeadline());
            trial.setScheduleFingerprint(request.scheduleFingerprint());
            trial.setStatus(iuh.fit.contract_service.enums.TrialStatus.NOT_STARTED);
            trial.setCreatedAt(now);
            trial.setUpdatedAt(now);
            agreementTrialRepository.save(trial);
        }

        // Dispatch async notification to tutor to sign
        if (request.tutorEmail() != null && !request.tutorEmail().isBlank()) {
            notificationDispatcher.sendAsync(
                    request.tutorEmail(),
                    request.tutorId(),
                    "Vui lòng ký hợp đồng lớp học",
                    "Bạn đã chấp nhận yêu cầu học viên. Hợp đồng đã được khởi tạo, vui lòng kiểm tra và ký xác nhận!",
                    "AGREEMENT_PENDING_TUTOR",
                    "AGREEMENT",
                    saved.getId().toString()
            );
        }

        // Dispatch async notification to student that request accepted and tutor is signing
        if (request.studentEmail() != null && !request.studentEmail().isBlank()) {
            notificationDispatcher.sendAsync(
                    request.studentEmail(),
                    request.studentId(),
                    "Yêu cầu tham gia lớp đã được chấp nhận",
                    "Gia sư đã chấp nhận yêu cầu của bạn. Hợp đồng đang chờ Gia sư ký trước khi gửi cho bạn xác nhận.",
                    "AGREEMENT_ACCEPTED",
                    "AGREEMENT",
                    saved.getId().toString()
            );
        }

        return ResponseEntity.ok(toAgreementDetail(saved));
    }

    @PostMapping("/agreements/{id}/sign")
    public ResponseEntity<?> signAgreement(
            @PathVariable UUID id,
            @RequestBody SignAgreementRequest request,
            HttpServletRequest httpServletRequest) {

        String ipAddress = httpServletRequest.getRemoteAddr();
        String userAgent = httpServletRequest.getHeader("User-Agent");

        ContractUserPrincipal currentUser = currentUserContext.requireCurrentUser();
        String effectiveRole = currentUser.activeRole();
        ContractAgreement agreement = agreementRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(org.springframework.http.HttpStatus.NOT_FOUND, "Agreement not found"));
        accessControl.requireCanSign(agreement, effectiveRole, currentUser);

        try {
            ContractAgreement updated = signatureService.signAgreement(
                    id,
                    currentUser.userId(),
                    currentUser.email(),
                    effectiveRole,
                    request.walletAddress(),
                    request.signature(),
                    null,
                    ipAddress,
                    userAgent
            );
            return ResponseEntity.ok(toAgreementDetail(updated));
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.internalServerError().body(Map.of("error", "Lỗi xử lý ký hợp đồng: " + e.getMessage()));
        }
    }

    @PostMapping("/agreements/{id}/payment-submitted")
    public ResponseEntity<?> submitPayment(
            @PathVariable UUID id,
            @RequestBody(required = false) Map<String, String> payload) {
        try {
            String txHash = payload != null ? payload.get("txHash") : null;
            ContractUserPrincipal currentUser = currentUserContext.requireCurrentUser();
            ContractAgreement agreement = agreementRepository.findById(id)
                    .orElseThrow(() -> new IllegalArgumentException("Hợp đồng không tồn tại: " + id));

            accessControl.requireCanSubmitPayment(agreement, currentUser);
            if (agreement.getStatus() != ContractAgreementStatus.WAITING_PAYMENT
                    && agreement.getStatus() != ContractAgreementStatus.PAYMENT_CONFIRMING
                    && agreement.getStatus() != ContractAgreementStatus.ACTIVE
                    && agreement.getStatus() != ContractAgreementStatus.COMPLETED) {
                return ResponseEntity.status(409).body(Map.of(
                        "error",
                        "Hợp đồng chưa được ghi nhận on-chain nên chưa thể nạp cọc.",
                        "status",
                        agreement.getStatus().name()));
            }
            ContractAgreement saved = fundingWorkflowService.recordPaymentSubmission(id, txHash);
            reconcileSubmittedPaymentTx(id, txHash);
            ContractAgreement current = agreementRepository.findById(id).orElse(saved);
            return ResponseEntity.ok(toAgreementDetail(current));
        } catch (ResponseStatusException e) {
            return ResponseEntity.status(e.getStatusCode()).body(Map.of("error", e.getReason() != null ? e.getReason() : "Forbidden"));
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.internalServerError().body(Map.of("error", "Lỗi ghi nhận thanh toán: " + e.getMessage()));
        }
    }

    private void reconcileSubmittedPaymentTx(UUID agreementId, String txHash) {
        if (txHash == null || txHash.isBlank()) {
            return;
        }
        BlockchainEventIngestionService ingestionService = blockchainEventIngestionService.getIfAvailable();
        if (ingestionService == null) {
            return;
        }
        try {
            int recovered = ingestionService.reconcileTransactionEvents(txHash);
            if (recovered > 0) {
                log.info("Recovered {} escrow event(s) from submitted payment tx {} for agreement {}",
                        recovered, txHash, agreementId);
            }
        } catch (RuntimeException exception) {
            log.warn("Submitted payment tx reconciliation deferred for agreement {} tx {}: {}",
                    agreementId, txHash, exception.getMessage());
        }
    }

    private String extractStudentEmail(ContractAgreement agreement) {
        if (agreement.getTermsJson() != null && agreement.getTermsJson().contains("\"studentEmail\":\"")) {
            try {
                int start = agreement.getTermsJson().indexOf("\"studentEmail\":\"") + 16;
                int end = agreement.getTermsJson().indexOf("\"", start);
                if (start > 15 && end > start) {
                    return agreement.getTermsJson().substring(start, end);
                }
            } catch (Exception ignored) {}
        }
        return null;
    }

    private boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private void validateTrialPolicySnapshot(InitiateAgreementRequest request) {
        boolean valid = Short.valueOf((short) 1).equals(request.trialPolicyVersion())
                && Integer.valueOf(1).equals(request.trialSessionSequence())
                && Integer.valueOf(2).equals(request.nextSessionSequence())
                && request.totalSessions() != null
                && request.totalSessions() >= 2
                && request.trialSessionStartAt() != null
                && request.nextSessionStartAt() != null
                && request.initialTrialDeadline() != null
                && request.trialSessionStartAt().isBefore(request.initialTrialDeadline())
                && request.nextSessionStartAt().toInstant().equals(request.initialTrialDeadline().toInstant())
                && request.scheduleFingerprint() != null
                && request.scheduleFingerprint().matches("^[0-9a-f]{64}$");
        if (!valid) {
            throw new ResponseStatusException(
                    org.springframework.http.HttpStatus.CONFLICT,
                    "Learning returned an invalid trial policy snapshot; agreement creation was stopped before signing");
        }
    }

    private boolean isIsoDate(String value) {
        try {
            java.time.LocalDate.parse(value);
            return true;
        } catch (java.time.format.DateTimeParseException | NullPointerException ex) {
            return false;
        }
    }

    private String resolveBytes32Hash(String suppliedHash, String source) {
        if (suppliedHash != null && suppliedHash.matches("^0x[0-9a-fA-F]{64}$")) {
            return suppliedHash.toLowerCase(Locale.ROOT);
        }
        return org.web3j.crypto.Hash.sha3String(source != null ? source : "");
    }

    private String nullToBlank(String value) {
        return value == null ? "" : value;
    }

    @GetMapping("/agreements/{id}/acceptances")
    public ResponseEntity<List<AcceptanceDto>> getAcceptances(@PathVariable UUID id) {
        ContractUserPrincipal currentUser = currentUserContext.requireCurrentUser();
        ContractAgreement agreement = agreementRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(org.springframework.http.HttpStatus.NOT_FOUND, "Agreement not found"));
        accessControl.requireCanViewAgreement(agreement, currentUser);

        List<AcceptanceDto> list = signatureService.getAcceptances(id).stream()
                .map(a -> new AcceptanceDto(
                        a.getId().toString(),
                        a.getAgreementId().toString(),
                        a.getUserId(),
                        a.getRole(),
                        a.getWalletAddress(),
                        a.getSignature(),
                        a.getAcceptedAt() != null ? a.getAcceptedAt().toString() : null,
                        a.getTermsHash(),
                        a.getContractVersion()
                ))
                .collect(Collectors.toList());
        return ResponseEntity.ok(list);
    }

    // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    // AGREEMENTS
    // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    @GetMapping("/agreements")
    public ResponseEntity<Page<AgreementSummaryDto>> listAgreements(
            @RequestParam(value = "status", required = false) String statusFilter,
            @RequestParam(value = "keyword", required = false) String keyword,
            @RequestParam(value = "terminationPending", required = false) Boolean terminationPending,
            @PageableDefault(size = 10) Pageable pageable) {

        ContractUserPrincipal currentUser = currentUserContext.requireCurrentUser();
        ContractAgreementStatus status = null;
        if (statusFilter != null && !statusFilter.isBlank()) {
            try {
                status = ContractAgreementStatus.valueOf(statusFilter.toUpperCase());
            } catch (IllegalArgumentException ignored) {}
        }
        Specification<ContractAgreement> spec = agreementScope(
                currentUser, status, keyword, Boolean.TRUE.equals(terminationPending));
        Page<ContractAgreement> result = agreementRepository.findAll(spec, normalizedPage(pageable, "createdAt"));
        Set<UUID> activeTerminationAgreementIds = terminationService.activeAgreementIds(
                result.getContent().stream().map(ContractAgreement::getId).toList());
        return ResponseEntity.ok(result.map(agreement -> toAgreementSummary(
                agreement, activeTerminationAgreementIds.contains(agreement.getId()))));
    }

    @org.springframework.transaction.annotation.Transactional(readOnly = true)
    @GetMapping("/admin/financial-overview")
    public ResponseEntity<AdminFinancialOverviewDto> getAdminFinancialOverview() {
        ContractUserPrincipal currentUser = currentUserContext.requireCurrentUser();
        accessControl.requireCanViewPlatformFinancials(currentUser);

        List<ContractAgreement> agreements = agreementRepository.findAll().stream()
                .filter(a -> !a.isLegacyExcluded())
                .toList();

        double totalEscrowFunded = 0.0;
        double totalTutorPaid = 0.0;
        double totalPlatformFee = 0.0;
        double totalStudentRefunded = 0.0;
        double totalSessionRefunded = 0.0;
        double totalTerminationRefunded = 0.0;
        double totalEscrowLocked = 0.0;
        int activeAgreements = 0;
        int settledSessions = 0;
        int pendingSessions = 0;
        int disputedSessions = 0;
        int completedTerminationItems = 0;

        String platformWallet = null;
        String escrowAddress = null;
        Long chainId = null;

        for (ContractAgreement a : agreements) {
            if (platformWallet == null) platformWallet = a.getPlatformWallet();
            if (escrowAddress == null) escrowAddress = a.getEscrowContractAddress();
            if (chainId == null) chainId = a.getChainId();

            boolean onchainFunded = hasConfirmedFundingEvent(a);
            if (onchainFunded) {
                totalEscrowFunded += toUsdc(a.getTotalAmountUsdcUnits(), a.getTokenDecimals());
                if (a.getStatus() == ContractAgreementStatus.ACTIVE) {
                    activeAgreements++;
                }

                var settlements = settlementRepository.findByAgreementId(a.getId());
                BigInteger agreementReleased = BigInteger.ZERO;
                BigInteger agreementRefunded = BigInteger.ZERO;

                for (var s : settlements) {
                    if (s.getStatus() == SettlementStatus.SETTLED) {
                        settledSessions++;
                        double tutorPart = toUsdc(s.getTutorAmount(), a.getTokenDecimals());
                        double platPart = toUsdc(s.getPlatformAmount(), a.getTokenDecimals());
                        double refPart = toUsdc(s.getStudentRefundAmount(), a.getTokenDecimals());
                        totalTutorPaid += tutorPart;
                        totalPlatformFee += platPart;
                        totalStudentRefunded += refPart;
                        totalSessionRefunded += refPart;

                        agreementReleased = agreementReleased
                                .add(zeroIfNull(s.getTutorAmount()))
                                .add(zeroIfNull(s.getPlatformAmount()));
                        agreementRefunded = agreementRefunded
                                .add(zeroIfNull(s.getStudentRefundAmount()));
                    } else if (s.getStatus() == SettlementStatus.PROPOSED) {
                        pendingSessions++;
                    } else if (s.getStatus() == SettlementStatus.DISPUTED) {
                        disputedSessions++;
                    } else if (s.getStatus() == SettlementStatus.REFUNDED) {
                        double refPart = toUsdc(s.getStudentRefundAmount(), a.getTokenDecimals());
                        totalStudentRefunded += refPart;
                        totalSessionRefunded += refPart;
                        agreementRefunded = agreementRefunded
                                .add(zeroIfNull(s.getStudentRefundAmount()));
                    }
                }

                BigInteger remaining = a.getTotalAmountUsdcUnits()
                        .subtract(agreementReleased)
                        .subtract(agreementRefunded)
                        .max(BigInteger.ZERO);
                if (a.getStatus() == ContractAgreementStatus.ACTIVE) {
                    totalEscrowLocked += toUsdc(remaining, a.getTokenDecimals());
                }
            }
        }

        Map<UUID, ContractAgreement> agreementMap = agreements.stream()
                .collect(Collectors.toMap(ContractAgreement::getId, a -> a, (left, right) -> left));
        for (var item : terminationItemRepository.findAll()) {
            if (!"COMPLETED".equalsIgnoreCase(item.getStatus()) || item.getRefundedUnits() == null) continue;
            ContractAgreement agreement = agreementMap.get(item.getAgreementId());
            if (agreement == null || !hasConfirmedFundingEvent(agreement)) continue;
            double refund = toUsdc(item.getRefundedUnits(), agreement.getTokenDecimals());
            totalTerminationRefunded += refund;
            totalStudentRefunded += refund;
            completedTerminationItems++;
        }

        AdminFinancialOverviewDto dto = new AdminFinancialOverviewDto(
                roundFourDecimals(totalEscrowFunded),
                roundFourDecimals(totalTutorPaid),
                roundFourDecimals(totalPlatformFee),
                roundFourDecimals(totalStudentRefunded),
                roundFourDecimals(totalSessionRefunded),
                roundFourDecimals(totalTerminationRefunded),
                roundFourDecimals(totalEscrowLocked),
                activeAgreements,
                settledSessions,
                pendingSessions,
                disputedSessions,
                completedTerminationItems,
                platformWallet,
                escrowAddress,
                chainId
        );
        return ResponseEntity.ok(dto);
    }

    @org.springframework.transaction.annotation.Transactional(readOnly = true)
    @GetMapping("/admin/settlements")
    public ResponseEntity<Page<AdminSettlementDetailDto>> listAdminSettlements(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String statusGroup,
            @RequestParam(required = false) String keyword,
            @PageableDefault(size = 10) Pageable pageable) {
        ContractUserPrincipal currentUser = currentUserContext.requireCurrentUser();
        accessControl.requireCanViewPlatformFinancials(currentUser);

        Specification<SessionSettlement> spec = (root, query, cb) -> {
            List<jakarta.persistence.criteria.Predicate> predicates = new ArrayList<>();
            predicates.add(cb.notEqual(root.get("status"), SettlementStatus.EXCLUDED_LEGACY));
            var agreement = root.join("agreement", jakarta.persistence.criteria.JoinType.LEFT);
            predicates.add(cb.or(cb.isNull(agreement.get("legacyExcluded")), cb.isFalse(agreement.get("legacyExcluded"))));
            if (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status)) {
                try { predicates.add(cb.equal(root.get("status"), SettlementStatus.valueOf(status.trim().toUpperCase()))); }
                catch (IllegalArgumentException ignored) {}
            } else if (statusGroup != null && "PENDING".equalsIgnoreCase(statusGroup.trim())) {
                predicates.add(root.get("status").in(
                        SettlementStatus.PREPARING,
                        SettlementStatus.PROPOSE_PENDING,
                        SettlementStatus.PROPOSED,
                        SettlementStatus.DISPUTE_OPENING,
                        SettlementStatus.DISPUTED,
                        SettlementStatus.FINALIZE_PENDING,
                        SettlementStatus.FAILED_RETRYABLE));
            }
            if (keyword != null && !keyword.isBlank()) {
                String pattern = "%" + keyword.trim().toLowerCase() + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(agreement.get("className")), pattern),
                        cb.like(cb.lower(agreement.get("studentName")), pattern),
                        cb.like(cb.lower(agreement.get("tutorName")), pattern)
                ));
            }
            return cb.and(predicates.toArray(jakarta.persistence.criteria.Predicate[]::new));
        };
        Page<SessionSettlement> result = settlementRepository.findAll(spec, normalizedPage(pageable, "updatedAt"));
        return ResponseEntity.ok(result.map(s -> toAdminSettlementDetailDto(s,
                Map.of(s.getAgreement().getId(), s.getAgreement()))));
    }

    @GetMapping("/agreements/{id}")
    public ResponseEntity<AgreementDetailDto> getAgreement(
            @PathVariable UUID id) {
        ContractUserPrincipal currentUser = currentUserContext.requireCurrentUser();
        return agreementRepository.findById(id)
                .filter(a -> accessControl.canViewAgreement(a, currentUser))
                .map(this::toAgreementDetail)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @org.springframework.transaction.annotation.Transactional(readOnly = true)
    @GetMapping("/agreements/{id}/settlements")
    public ResponseEntity<List<SettlementDto>> getSettlements(
            @PathVariable UUID id) {
        ContractUserPrincipal currentUser = currentUserContext.requireCurrentUser();
        return agreementRepository.findById(id)
                .filter(a -> accessControl.canViewAgreement(a, currentUser))
                .map(agreement -> {
                    short decimals = agreement.getTokenDecimals();
                    List<SettlementDto> list = settlementRepository
                            .findByAgreementId(agreement.getId())
                            .stream()
                            .sorted(Comparator.comparing(SessionSettlement::getCreatedAt))
                            .map(s -> toSettlementDto(s, decimals))
                            .collect(Collectors.toList());
                    return ResponseEntity.ok(list);
                }).orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/agreements/{id}/register-onchain")
    public ResponseEntity<Map<String, Object>> triggerRegistrationOnchain(@PathVariable UUID id) {
        ContractUserPrincipal currentUser = currentUserContext.requireCurrentUser();
        ContractAgreement agreement = agreementRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(org.springframework.http.HttpStatus.NOT_FOUND, "Agreement not found"));
        if (!accessControl.canViewAgreement(agreement, currentUser)) {
            throw new ResponseStatusException(org.springframework.http.HttpStatus.FORBIDDEN, "Access denied");
        }
        if (agreement.getStatus() != ContractAgreementStatus.PREPARING_BLOCKCHAIN) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "message", "Hợp đồng không ở trạng thái PREPARING_BLOCKCHAIN (hiện tại: " + agreement.getStatus() + ")"
            ));
        }
        BlockchainTransactionIntentResult result = registrationWorkflowService.initiateRegistration(id);
        return ResponseEntity.ok(Map.of(
                "success", true,
                "status", result.status().name(),
                "transactionId", result.transactionId().toString(),
                "idempotencyKey", result.idempotencyKey()
        ));
    }

    @PostMapping("/agreements/{id}/settlements/propose")
    public ResponseEntity<Map<String, Object>> proposeSettlement(
            @PathVariable UUID id,
            @RequestBody ProposeSettlementRequest body) {
        try {
            ContractUserPrincipal currentUser = currentUserContext.requireCurrentUser();
            ContractAgreement agreement = agreementRepository.findById(id)
                    .orElseThrow(() -> new ResponseStatusException(org.springframework.http.HttpStatus.NOT_FOUND, "Agreement not found"));
            accessControl.requireCanManuallyProposeSettlement(agreement, currentUser);

            SettlementOutcome outcome = SettlementOutcome.valueOf(body.outcome().trim().toUpperCase(Locale.ROOT));
            requireSettlementEligible(agreement);
            String evidenceHash = resolveBytes32Hash(
                    body.evidenceHash(),
                    "SETTLEMENT:" + id + ":" + body.sessionId() + ":" + body.outcome() + ":" + nullToBlank(body.evidence()));
            BlockchainTransactionIntentResult result = settlementWorkflowService.initiateSessionProposal(
                    id, body.sessionId(), outcome, evidenceHash);
            SessionSettlement settlement = settlementRepository.findByAgreementIdAndSessionId(id, body.sessionId())
                    .orElseThrow();

            return ResponseEntity.ok(Map.of(
                    "success", true,
                    "agreementId", id.toString(),
                    "settlementId", settlement.getId().toString(),
                    "transactionStatus", result.status().name()));
        } catch (ResponseStatusException e) {
            return ResponseEntity.status(e.getStatusCode())
                    .body(Map.of("error", e.getReason() != null ? e.getReason() : "Forbidden"));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @PostMapping("/settlements/{id}/finalize")
    public ResponseEntity<Map<String, Object>> finalizeSettlement(@PathVariable UUID id) {
        try {
            ContractUserPrincipal currentUser = currentUserContext.requireCurrentUser();
            SessionSettlement settlement = settlementRepository.findById(id)
                    .orElseThrow(() -> new ResponseStatusException(org.springframework.http.HttpStatus.NOT_FOUND, "Settlement not found"));
            accessControl.requireCanManageSettlement(settlement.getAgreement(), currentUser);

            BlockchainTransactionIntentResult result = settlementWorkflowService.initiateSessionFinalization(id);
            return ResponseEntity.ok(Map.of(
                    "success", true,
                    "settlementId", id.toString(),
                    "transactionStatus", result.status().name()));
        } catch (ResponseStatusException e) {
            return ResponseEntity.status(e.getStatusCode())
                    .body(Map.of("error", e.getReason() != null ? e.getReason() : "Forbidden"));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @PostMapping("/agreements/{agreementId}/settlements/{sessionId}/dispute")
    public ResponseEntity<Map<String, Object>> openDispute(
            @PathVariable UUID agreementId,
            @PathVariable Long sessionId,
            @RequestBody OpenDisputeRequest body) {
        try {
            if (body == null || body.reason() == null || body.reason().isBlank()) {
                return ResponseEntity.badRequest().body(Map.of("error", "Dispute reason is required."));
            }
            String normalizedReason = body.reason().trim();
            String normalizedEvidenceObjectKey = body.evidenceObjectKey() != null
                    ? body.evidenceObjectKey().trim()
                    : null;
            ContractUserPrincipal currentUser = currentUserContext.requireCurrentUser();
            ContractAgreement agreement = agreementRepository.findById(agreementId)
                    .orElseThrow(() -> new ResponseStatusException(org.springframework.http.HttpStatus.NOT_FOUND, "Agreement not found"));
            accessControl.requireCanOpenDispute(agreement, currentUser);
            SessionSettlement settlement = settlementRepository.findByAgreementIdAndSessionId(agreementId, sessionId)
                    .orElseThrow(() -> new ResponseStatusException(org.springframework.http.HttpStatus.NOT_FOUND, "Settlement not found"));

            String evidenceHash = resolveBytes32Hash(
                    body.evidenceHash(),
                    "DISPUTE:" + agreementId + ":" + sessionId + ":" + normalizedReason + ":" + nullToBlank(normalizedEvidenceObjectKey));
            BlockchainTransactionIntentResult result = disputeWorkflowService.initiateDisputeOpening(
                    settlement.getId(),
                    currentUser.userId(),
                    currentUser.activeRole(),
                    normalizedReason,
                    evidenceHash,
                    normalizedEvidenceObjectKey,
                    body.contentType(),
                    body.sha256());

            return ResponseEntity.ok(Map.of(
                    "success", true,
                    "agreementId", agreementId.toString(),
                    "settlementId", settlement.getId().toString(),
                    "transactionStatus", result.status().name()));
        } catch (ResponseStatusException e) {
            return ResponseEntity.status(e.getStatusCode())
                    .body(Map.of("error", e.getReason() != null ? e.getReason() : "Forbidden"));
        } catch (SecurityException e) {
            return ResponseEntity.status(403).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @PostMapping("/agreements/{id}/expire")
    public ResponseEntity<Map<String, Object>> expireAgreement(@PathVariable UUID id) {
        try {
            ContractUserPrincipal currentUser = currentUserContext.requireCurrentUser();
            ContractAgreement agreement = agreementRepository.findById(id)
                    .orElseThrow(() -> new ResponseStatusException(org.springframework.http.HttpStatus.NOT_FOUND, "Agreement not found"));
            accessControl.requireCanManageAgreementLifecycle(agreement, currentUser);
            BlockchainTransactionIntentResult result = lifecycleWorkflowService.initiateExpiration(id);
            return ResponseEntity.ok(Map.of(
                    "success", true,
                    "agreementId", id.toString(),
                    "transactionStatus", result.status().name()));
        } catch (ResponseStatusException e) {
            return ResponseEntity.status(e.getStatusCode())
                    .body(Map.of("error", e.getReason() != null ? e.getReason() : "Forbidden"));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @PostMapping("/agreements/{id}/cancel")
    public ResponseEntity<Map<String, Object>> cancelAgreement(
            @PathVariable UUID id,
            @RequestBody(required = false) LifecycleReasonRequest body) {
        try {
            ContractUserPrincipal currentUser = currentUserContext.requireCurrentUser();
            ContractAgreement agreement = agreementRepository.findById(id)
                    .orElseThrow(() -> new ResponseStatusException(org.springframework.http.HttpStatus.NOT_FOUND, "Agreement not found"));
            accessControl.requireCanManageAgreementLifecycle(agreement, currentUser);
            requireOperationalFundingForActiveAgreement(agreement);
            BlockchainTransactionIntentResult result = lifecycleWorkflowService.initiateCancellation(
                    id, body != null ? body.reason() : "");
            return ResponseEntity.ok(Map.of(
                    "success", true,
                    "agreementId", id.toString(),
                    "transactionStatus", result.status().name()));
        } catch (ResponseStatusException e) {
            return ResponseEntity.status(e.getStatusCode())
                    .body(Map.of("error", e.getReason() != null ? e.getReason() : "Forbidden"));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @GetMapping("/agreements/{id}/transactions")
    public ResponseEntity<List<BlockchainTxDto>> getTransactions(
            @PathVariable UUID id) {
        ContractUserPrincipal currentUser = currentUserContext.requireCurrentUser();
        ContractAgreement agreement = agreementRepository.findById(id).orElse(null);
        if (agreement == null || !accessControl.canViewAgreement(agreement, currentUser)) {
            return ResponseEntity.notFound().build();
        }

        List<BlockchainTxDto> list = new ArrayList<>(transactionRepository.findAll().stream()
                .filter(t -> id.equals(t.getAgreementId()))
                .sorted(Comparator.comparing(BlockchainTransaction::getCreatedAt))
                .map(this::toTxDto)
                .collect(Collectors.toList()));

        escrowPaymentRepository.findByAgreementId(id).ifPresent(p -> {
            if (p.getFundTxHash() != null && p.getFundTxHash().startsWith("0x") && !p.getFundTxHash().equals("0x_escrow_deposit_tx")) {
                boolean alreadyListed = list.stream().anyMatch(t -> p.getFundTxHash().equalsIgnoreCase(t.transactionHash()));
                if (!alreadyListed) {
                    list.add(new BlockchainTxDto(
                            UUID.randomUUID().toString(),
                            "DEPOSIT_ESCROW",
                            p.getFundTxHash(),
                            p.getStatus().name(),
                            p.getConfirmedBlockNumber(),
                            (short) 1,
                            id.toString(),
                            null,
                            p.getChainId(),
                            p.getCreatedAt() != null ? p.getCreatedAt().format(DateTimeFormatter.ISO_OFFSET_DATE_TIME) : null,
                            p.getUpdatedAt() != null ? p.getUpdatedAt().format(DateTimeFormatter.ISO_OFFSET_DATE_TIME) : null,
                            null
                    ));
                }
            }
        });

        return ResponseEntity.ok(list);
    }

    // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    // DISPUTES
    // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    @GetMapping("/disputes")
    public ResponseEntity<Page<DisputeSummaryDto>> listDisputes(
            @RequestParam(value = "status", required = false) String statusFilter,
            @RequestParam(value = "statusGroup", required = false) String statusGroup,
            @RequestParam(value = "origin", required = false) String origin,
            @RequestParam(value = "reviewer", required = false) String reviewer,
            @RequestParam(value = "actor", required = false) String actor,
            @RequestParam(value = "keyword", required = false) String keyword,
            @RequestParam(value = "reportOnly", defaultValue = "false") boolean reportOnly,
            @RequestParam(value = "from", required = false) Instant from,
            @RequestParam(value = "to", required = false) Instant to,
            @PageableDefault(size = 10) Pageable pageable) {

        ContractUserPrincipal currentUser = currentUserContext.requireCurrentUser();
        DisputeStatus status = null;
        if (statusFilter != null && !statusFilter.isBlank()) {
            try {
                status = DisputeStatus.valueOf(statusFilter.toUpperCase());
            } catch (IllegalArgumentException ignored) {}
        }
        Page<Dispute> result = disputeRepository.findAll(
                disputeScope(currentUser, status, statusGroup, origin, reviewer, actor, keyword, reportOnly, from, to),
                normalizedPage(pageable, reportOnly ? "resolvedAt" : "createdAt"));
        return ResponseEntity.ok(result.map(dispute -> toDisputeDto(dispute, currentUser)));
    }

    @GetMapping("/disputes/{id}")
    public ResponseEntity<DisputeSummaryDto> getDispute(@PathVariable UUID id) {
        ContractUserPrincipal currentUser = currentUserContext.requireCurrentUser();
        return disputeRepository.findByIdWithSettlementAndAgreement(id)
                .filter(dispute -> accessControl.canViewDispute(dispute, currentUser))
                .map(dispute -> toDisputeDto(dispute, currentUser))
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    /**
     * Resolve dispute â€” ADMIN resolves all, STAFF only own-classroom disputes.
     */
    @PostMapping("/disputes/{id}/resolve")
    public ResponseEntity<Map<String, Object>> resolveDispute(
            @PathVariable UUID id,
            @RequestBody ResolveDisputeRequest body) {

        ContractUserPrincipal currentUser = currentUserContext.requireCurrentUser();
        if (!currentUser.hasActiveAuthority("ADMIN") && !currentUser.hasActiveAuthority("STAFF")) {
            return ResponseEntity.status(403)
                    .body(Map.of("error", "Chỉ Admin hoặc Staff mới có quyền xử lý khiếu nại."));
        }

        Dispute dispute = disputeRepository.findByIdWithSettlementAndAgreement(id).orElse(null);
        if (dispute == null) return ResponseEntity.notFound().build();
        if (body == null || body.reason() == null || body.reason().isBlank()) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "Vui lòng nhập lý do phán quyết khiếu nại."));
        }
        String normalizedReason = body.reason().trim();

        // STAFF scope check
        if (currentUser.hasActiveAuthority("STAFF")) {
            String reviewer = dispute.getSettlement().getAgreement().getClassroomReviewerEmail();
            if (!currentUser.email().equalsIgnoreCase(reviewer)) {
                return ResponseEntity.status(403)
                        .body(Map.of("error", "Staff chỉ được xử lý khiếu nại thuộc lớp mình duyệt."));
            }
        }

        try {
            // Build a simple audit hash from the reason text
            String resolutionHash = org.web3j.crypto.Hash.sha3String(
                    "RESOLVE:" + id + ":" + normalizedReason);
            BlockchainTransactionIntentResult result = disputeWorkflowService.initiateDisputeResolution(
                    id,
                    currentUser.userId(),
                    currentUser.email(),
                    currentUser.activeRole(),
                    body.approved(),
                    normalizedReason,
                    resolutionHash
            );
            return ResponseEntity.ok(Map.of(
                    "success", true,
                    "disputeId", id.toString(),
                    "resolution", body.approved() ? "APPROVED" : "REJECTED",
                    "transactionStatus", result.status().name()
            ));
        } catch (SecurityException e) {
            return ResponseEntity.status(403).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    // ALL TRANSACTIONS (Admin view)
    // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    public record TutorEvidenceRequest(
            String responseText,
            String evidenceFileUrl
    ) {}

    /**
     * Gia sư nộp giải trình và bằng chứng đối chất khi nhận được thông báo khiếu nại.
     */
    @PutMapping("/disputes/{id}/tutor-evidence")
    public ResponseEntity<?> submitTutorDisputeEvidence(
            @PathVariable UUID id,
            @RequestBody TutorEvidenceRequest body) {
        Dispute dispute = disputeRepository.findByIdWithSettlementAndAgreement(id).orElse(null);
        if (dispute == null) return ResponseEntity.notFound().build();

        ContractUserPrincipal currentUser = currentUserContext.requireCurrentUser();
        accessControl.requireCanSign(dispute.getSettlement().getAgreement(), "TUTOR", currentUser);
        if (!"STUDENT".equalsIgnoreCase(dispute.getComplainantRole())) {
            return ResponseEntity.badRequest().body(Map.of(
                    "error", "Tutor can respond only to a complaint submitted by the Student."));
        }
        if (dispute.getStatus() != DisputeStatus.OPEN) {
            return ResponseEntity.badRequest().body(Map.of("error", "Only open disputes accept tutor evidence."));
        }
        if (body == null || body.responseText() == null || body.responseText().isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Tutor response is required."));
        }
        try {
            Dispute saved = disputeWorkflowService.submitTutorResponse(
                    id, currentUser.userId(), body.responseText(), body.evidenceFileUrl());
            return ResponseEntity.ok(toDisputeDto(saved, currentUser));
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    public record LegacyProposeSettlementRequest(
            String outcome, // BOTH_PRESENT, STUDENT_ABSENT_TUTOR_PRESENT, TUTOR_ABSENT
            String evidenceHash
    ) {}

    /**
     * Đề xuất quyết toán buổi học cho 1 agreement cụ thể trên Sepolia Blockchain.
     */
    @PostMapping("/agreements/{agreementId}/sessions/{sessionId}/propose")
    public ResponseEntity<?> proposeSessionSettlement(
            @PathVariable UUID agreementId,
            @PathVariable Long sessionId,
            @RequestBody(required = false) LegacyProposeSettlementRequest body) {
        ContractAgreement agreement = agreementRepository.findById(agreementId)
                .orElseThrow(() -> new ResponseStatusException(org.springframework.http.HttpStatus.NOT_FOUND, "Agreement not found"));
        accessControl.requireCanManuallyProposeSettlement(agreement, currentUserContext.requireCurrentUser());
        if (body == null || body.outcome() == null || body.outcome().isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "A manual settlement outcome is required."));
        }
        try {
            requireSettlementEligible(agreement);
            String outcomeStr = body.outcome().trim().toUpperCase(Locale.ROOT);
            iuh.fit.contract_service.enums.SettlementOutcome outcome =
                    iuh.fit.contract_service.enums.SettlementOutcome.valueOf(outcomeStr);

            String evidenceHash = body != null && body.evidenceHash() != null && !body.evidenceHash().isBlank()
                    ? body.evidenceHash()
                    : org.web3j.crypto.Hash.sha3String("PROPOSE:" + agreementId + ":" + sessionId);

            BlockchainTransactionIntentResult result = settlementWorkflowService
                    .initiateSessionProposal(agreementId, sessionId, outcome, evidenceHash);

            return ResponseEntity.ok(Map.of(
                    "success", true,
                    "agreementId", agreementId.toString(),
                    "sessionId", sessionId,
                    "outcome", outcome.name(),
                    "transactionStatus", result.status().name(),
                    "idempotencyKey", result.idempotencyKey()
            ));
        } catch (ResponseStatusException e) {
            return ResponseEntity.status(e.getStatusCode())
                    .body(Map.of("error", e.getReason() != null ? e.getReason() : "Settlement rejected"));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    /**
     * Đề xuất quyết toán buổi học theo classroomId cho tất cả các agreement ACTIVE trong lớp đó.
     */
    @PostMapping("/classrooms/{classroomId}/sessions/{sessionId}/propose")
    public ResponseEntity<?> proposeSettlementByClassroom(
            @PathVariable Long classroomId,
            @PathVariable Long sessionId,
            @RequestBody(required = false) LegacyProposeSettlementRequest body) {
        List<ContractAgreement> agreements = agreementRepository.findAll().stream()
                .filter(a -> a.getClassroomId().equals(classroomId) && isSettlementEligible(a))
                .toList();

        if (agreements.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Không tìm thấy hợp đồng ACTIVE nào cho lớp học: " + classroomId));
        }

        ContractUserPrincipal currentUser = currentUserContext.requireCurrentUser();
        agreements.forEach(agreement -> accessControl.requireCanManuallyProposeSettlement(agreement, currentUser));
        if (body == null || body.outcome() == null || body.outcome().isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "A manual settlement outcome is required."));
        }
        List<Map<String, Object>> results = new ArrayList<>();
        for (ContractAgreement agreement : agreements) {
            try {
                String outcomeStr = body.outcome().trim().toUpperCase(Locale.ROOT);
                iuh.fit.contract_service.enums.SettlementOutcome outcome =
                        iuh.fit.contract_service.enums.SettlementOutcome.valueOf(outcomeStr);

                String evidenceHash = body != null && body.evidenceHash() != null && !body.evidenceHash().isBlank()
                        ? body.evidenceHash()
                        : org.web3j.crypto.Hash.sha3String("PROPOSE:" + agreement.getId() + ":" + sessionId);

                BlockchainTransactionIntentResult res = settlementWorkflowService
                        .initiateSessionProposal(agreement.getId(), sessionId, outcome, evidenceHash);

                results.add(Map.of(
                        "agreementId", agreement.getId().toString(),
                        "studentId", agreement.getStudentId(),
                        "status", res.status().name()
                ));
            } catch (Exception e) {
                results.add(Map.of(
                        "agreementId", agreement.getId().toString(),
                        "studentId", agreement.getStudentId(),
                        "error", e.getMessage()
                ));
            }
        }

        return ResponseEntity.ok(Map.of("classroomId", classroomId, "sessionId", sessionId, "proposals", results));
    }

    public record StudentAttendanceOutcome(Long studentId, String outcome) {}
    public record InternalAutoProposeRequest(
            List<StudentAttendanceOutcome> attendances,
            Long learningSessionId,
            Integer sessionSequence,
            String tutorAttendanceOutcome,
            OffsetDateTime finalizedAt,
            String sourceEventId,
            Integer nextSessionSequence,
            OffsetDateTime nextSessionStartAt
    ) {
        public InternalAutoProposeRequest(List<StudentAttendanceOutcome> attendances) {
            this(attendances, null, null, null, null, null, null, null);
        }
    }

    /**
     * Internal endpoint called by learning-service when a session is finalized/completed.
     * Automatically initiates settlement proposals for all ACTIVE agreements in the classroom.
     */
    @PostMapping("/internal/classrooms/{classroomId}/sessions/{sessionId}/auto-propose")
    public ResponseEntity<?> internalAutoProposeSettlement(
            @PathVariable Long classroomId,
            @PathVariable Long sessionId,
            @RequestBody(required = false) InternalAutoProposeRequest body) {

        if (body != null && body.sourceEventId() != null && tutorAttendanceSignalService != null) {
            tutorAttendanceSignalService.ingest(
                    classroomId,
                    body.learningSessionId(),
                    body.sessionSequence(),
                    body.tutorAttendanceOutcome(),
                    body.finalizedAt(),
                    body.sourceEventId(),
                    body.nextSessionSequence(),
                    body.nextSessionStartAt()
            );
            if (terminationSignals != null) {
                terminationSignals.detectForClassroom(classroomId, body.nextSessionSequence(), body.nextSessionStartAt());
            }
        }

        List<ContractAgreement> classroomAgreements = agreementRepository.findAll().stream()
                .filter(a -> classroomId.equals(a.getClassroomId()))
                .toList();
        List<ContractAgreement> agreements = classroomAgreements.stream()
                .filter(this::isSettlementEligible)
                .filter(a -> a.getTerminationCutoffSession() == null || a.getTerminationCutoffSession() < 0
                        || sessionId <= a.getTerminationCutoffSession())
                .toList();

        Map<Long, String> outcomeByStudent = new HashMap<>();
        if (body != null && body.attendances() != null) {
            for (StudentAttendanceOutcome att : body.attendances()) {
                if (att.studentId() != null && att.outcome() != null) {
                    outcomeByStudent.put(att.studentId(), att.outcome().trim().toUpperCase(Locale.ROOT));
                }
            }
        }

        List<Map<String, Object>> results = new ArrayList<>();
        for (ContractAgreement agreement : agreements) {
            try {
                // Open the contractual decision window from the completed Learning session first.
                // Settlement proposal failures must not remove or delay this student right.
                terminationService.openTrialDecisionWindow(agreement.getId(), sessionId.intValue());
                var existingOpt = settlementRepository.findByAgreementIdAndSessionId(agreement.getId(), sessionId);
                if (existingOpt.isPresent() && existingOpt.get().getStatus() != SettlementStatus.PREPARING && existingOpt.get().getStatus() != SettlementStatus.PROPOSE_PENDING) {
                    results.add(Map.of(
                            "agreementId", agreement.getId().toString(),
                            "studentId", agreement.getStudentId(),
                            "status", existingOpt.get().getStatus().name(),
                            "skipped", true
                    ));
                    continue;
                }

                // Missing or corrupt attendance must never become a tutor payout.
                SettlementOutcome outcome = resolveAttendanceOutcome(outcomeByStudent, agreement.getStudentId());

                String evidenceHash = org.web3j.crypto.Hash.sha3String("PROPOSE:" + agreement.getId() + ":" + sessionId);
                BlockchainTransactionIntentResult res = settlementWorkflowService
                        .initiateSessionProposal(agreement.getId(), sessionId, outcome, evidenceHash);

                try {
                    notificationDispatcher.sendAsync(
                            agreement.getTutorEmail(),
                            agreement.getTutorId(),
                            "Đề xuất quyết toán Buổi #" + sessionId,
                            "Buổi học #" + sessionId + " đã hoàn thành. Hệ thống đã mở đề xuất quyết toán (" + outcome.name() + ").",
                            "SETTLEMENT_PROPOSED",
                            "CONTRACT_AGREEMENT",
                            agreement.getId().toString()
                    );
                    notificationDispatcher.sendAsync(
                            agreement.getStudentEmail(),
                            agreement.getStudentId(),
                            "Quyết toán Buổi #" + sessionId,
                            "Buổi học #" + sessionId + " đã hoàn thành (" + outcome.name() + "). Đề xuất quyết toán đang chờ xác nhận on-chain; thời hạn khiếu nại 24h chỉ bắt đầu sau khi giao dịch được xác nhận.",
                            "SETTLEMENT_PROPOSED",
                            "CONTRACT_AGREEMENT",
                            agreement.getId().toString()
                    );
                } catch (Exception ex) {
                    // ignore notification failure
                }

                if (agreementTrialRepository != null) {
                    agreementTrialRepository.findByAgreementId(agreement.getId()).ifPresent(trial -> {
                        if (trial.getTrialSessionSequence() != null
                                && trial.getTrialSessionSequence().equals(sessionId.intValue())
                                && trial.getStatus() == iuh.fit.contract_service.enums.TrialStatus.NOT_STARTED) {
                            trial.setStatus(iuh.fit.contract_service.enums.TrialStatus.DECISION_OPEN);
                            trial.setUpdatedAt(OffsetDateTime.now(java.time.ZoneOffset.UTC));
                            agreementTrialRepository.save(trial);
                            try {
                                notificationDispatcher.sendAsync(
                                        agreement.getStudentEmail(),
                                        agreement.getStudentId(),
                                        "Giai đoạn trải nghiệm: Mở thời hạn dừng học",
                                        "Buổi học trải nghiệm đã hoàn thành (" + outcome.name() + "). Bạn có quyền dừng khóa học và nhận hoàn lại học phí các buổi chưa học trước hạn " + trial.getTrialDeadline() + ".",
                                        "TRIAL_DECISION_OPENED",
                                        "CONTRACT_AGREEMENT",
                                        agreement.getId().toString()
                                );
                            } catch (Exception ex) {
                                // ignore notification error
                            }
                        }
                    });
                }

                results.add(Map.of(
                        "agreementId", agreement.getId().toString(),
                        "studentId", agreement.getStudentId(),
                        "status", res.status().name(),
                        "outcome", outcome.name()
                ));
            } catch (Exception e) {
                results.add(Map.of(
                        "agreementId", agreement.getId().toString(),
                        "studentId", agreement.getStudentId(),
                        "error", e.getMessage()
                ));
            }
        }

        // Learning must not mark the delivery as acknowledged while an enrolled
        // student's agreement is still awaiting funding/reconciliation. A terminal
        // agreement is safe to skip only if this session was settled already or
        // falls strictly after its confirmed cancellation cutoff.
        if (body != null && body.attendances() != null) {
            body.attendances().stream()
                    .filter(att -> att != null && att.studentId() != null)
                    .map(StudentAttendanceOutcome::studentId)
                    .distinct()
                    .filter(studentId -> agreements.stream().noneMatch(a -> studentId.equals(a.getStudentId())))
                    .forEach(studentId -> {
                        List<ContractAgreement> studentAgreements = classroomAgreements.stream()
                                .filter(a -> studentId.equals(a.getStudentId()))
                                .toList();
                        boolean alreadyAccountedFor = !studentAgreements.isEmpty()
                                && studentAgreements.stream().allMatch(a ->
                                        isTerminalAttendanceAccountedFor(a, sessionId));
                        results.add(alreadyAccountedFor
                                ? Map.of("studentId", studentId, "status", "ALREADY_ACCOUNTED_FOR", "skipped", true)
                                : Map.of("studentId", studentId, "error", "Funded agreement or confirmed terminal settlement not ready"));
                    });
        }

        return ResponseEntity.ok(Map.of("classroomId", classroomId, "sessionId", sessionId, "proposals", results));
    }

    private boolean isTerminalAttendanceAccountedFor(ContractAgreement agreement, Long sessionId) {
        if (agreement.getStatus() != ContractAgreementStatus.CANCELLED
                && agreement.getStatus() != ContractAgreementStatus.COMPLETED) {
            return false;
        }
        if (agreement.getStatus() == ContractAgreementStatus.CANCELLED
                && agreement.getTerminationCutoffSession() != null
                && sessionId > agreement.getTerminationCutoffSession()) {
            return true;
        }
        return settlementRepository.findByAgreementIdAndSessionId(agreement.getId(), sessionId)
                .map(settlement -> settlement.getStatus() == SettlementStatus.SETTLED
                        || settlement.getStatus() == SettlementStatus.REFUNDED)
                .orElse(false);
    }

    public record TrialOptOutRequest(String reason, String signature, String signerWallet, Long requestedAtTimestamp) {}

    @PostMapping("/agreements/{agreementId}/trial/opt-out")
    public ResponseEntity<?> trialOptOut(
            @PathVariable UUID agreementId,
            @RequestBody TrialOptOutRequest request) {
        ContractUserPrincipal currentUser = currentUserContext.requireCurrentUser();
        var view = terminationService.trialOptOut(
                agreementId,
                request.reason(),
                request.signature(),
                request.signerWallet(),
                request.requestedAtTimestamp(),
                currentUser
        );
        return ResponseEntity.ok(view);
    }



    @GetMapping("/transactions")
    public ResponseEntity<Page<BlockchainTxDto>> listAllTransactions(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String statusGroup,
            @PageableDefault(size = 10) Pageable pageable) {

        ContractUserPrincipal currentUser = currentUserContext.requireCurrentUser();
        Specification<BlockchainTransaction> spec = (root, query, cb) -> cb.conjunction();
        if (!accessControl.canViewAllTransactions(currentUser)) {
            accessControl.requireCanViewOwnTransactions(currentUser);
            spec = (root, query, cb) -> {
                var agreementIds = query.subquery(UUID.class);
                var agreement = agreementIds.from(ContractAgreement.class);
                List<jakarta.persistence.criteria.Predicate> owners = new ArrayList<>();
                if (currentUser.userId() != null) {
                    owners.add(cb.equal(agreement.get("studentId"), currentUser.userId()));
                    owners.add(cb.equal(agreement.get("tutorId"), currentUser.userId()));
                }
                if (!currentUser.email().isBlank()) {
                    owners.add(cb.equal(cb.lower(agreement.get("studentEmail")), currentUser.email().toLowerCase()));
                    owners.add(cb.equal(cb.lower(agreement.get("tutorEmail")), currentUser.email().toLowerCase()));
                }
                agreementIds.select(agreement.get("id")).where(cb.or(owners.toArray(jakarta.persistence.criteria.Predicate[]::new)));
                return root.get("agreementId").in(agreementIds);
            };
        }
        if (keyword != null && !keyword.isBlank()) {
            String pattern = "%" + keyword.trim().toLowerCase() + "%";
            Specification<BlockchainTransaction> searchSpec = (root, query, cb) -> cb.or(
                    cb.like(cb.lower(root.get("action")), pattern),
                    cb.like(cb.lower(root.get("transactionHash")), pattern),
                    cb.like(cb.lower(root.get("status").as(String.class)), pattern)
            );
            spec = spec.and(searchSpec);
        }
        if (statusGroup != null && "FAILED".equalsIgnoreCase(statusGroup.trim())) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("status"), BlockchainTransactionStatus.FAILED));
        }
        return ResponseEntity.ok(transactionRepository.findAll(spec, normalizedPage(pageable, "createdAt")).map(this::toTxDto));
    }

    // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    // MAPPERS
    // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    private Pageable normalizedPage(Pageable requested, String primarySort) {
        int page = requested == null ? 0 : Math.max(0, requested.getPageNumber());
        int size = requested == null ? 10 : Math.min(50, Math.max(1, requested.getPageSize()));
        return PageRequest.of(page, size, Sort.by(Sort.Order.desc(primarySort), Sort.Order.desc("id")));
    }

    private Specification<ContractAgreement> agreementScope(
            ContractUserPrincipal user,
            ContractAgreementStatus status,
            String keyword,
            boolean terminationPending) {
        return (root, query, cb) -> {
            List<jakarta.persistence.criteria.Predicate> predicates = new ArrayList<>();
            if (user.hasActiveAuthority("STAFF")) {
                predicates.add(cb.equal(cb.lower(root.get("classroomReviewerEmail")), user.email().toLowerCase()));
            } else if (!user.hasActiveAuthority("ADMIN")) {
                List<jakarta.persistence.criteria.Predicate> owners = new ArrayList<>();
                if (user.hasActiveAuthority("STUDENT")) {
                    if (user.userId() != null) owners.add(cb.equal(root.get("studentId"), user.userId()));
                    if (!user.email().isBlank()) owners.add(cb.equal(cb.lower(root.get("studentEmail")), user.email().toLowerCase()));
                } else if (user.hasActiveAuthority("TUTOR")) {
                    if (user.userId() != null) owners.add(cb.equal(root.get("tutorId"), user.userId()));
                    if (!user.email().isBlank()) owners.add(cb.equal(cb.lower(root.get("tutorEmail")), user.email().toLowerCase()));
                } else {
                    owners.add(cb.disjunction());
                }
                predicates.add(cb.or(owners.toArray(jakarta.persistence.criteria.Predicate[]::new)));
            }
            if (status != null) predicates.add(cb.equal(root.get("status"), status));
            if (keyword != null && !keyword.isBlank()) {
                String pattern = "%" + keyword.trim().toLowerCase() + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("className")), pattern),
                        cb.like(cb.lower(root.get("studentEmail")), pattern),
                        cb.like(cb.lower(root.get("tutorEmail")), pattern)
                ));
            }
            if (terminationPending) {
                var activeAnchor = query.subquery(UUID.class);
                var anchorCase = activeAnchor.from(TerminationCase.class);
                activeAnchor.select(anchorCase.get("id")).where(
                        cb.not(cb.upper(anchorCase.get("status")).in("REJECTED", "COMPLETED")),
                        cb.equal(anchorCase.get("anchorAgreementId"), root.get("id")));

                var activeItem = query.subquery(UUID.class);
                var item = activeItem.from(TerminationItem.class);
                var itemCase = activeItem.from(TerminationCase.class);
                activeItem.select(item.get("id")).where(
                        cb.equal(item.get("agreementId"), root.get("id")),
                        cb.equal(item.get("caseId"), itemCase.get("id")),
                        cb.not(cb.upper(itemCase.get("status")).in("REJECTED", "COMPLETED")));

                predicates.add(cb.or(cb.exists(activeAnchor), cb.exists(activeItem)));
            }
            return cb.and(predicates.toArray(jakarta.persistence.criteria.Predicate[]::new));
        };
    }

    private Specification<Dispute> disputeScope(
            ContractUserPrincipal user,
            DisputeStatus status,
            String statusGroup,
            String origin,
            String reviewer,
            String actor,
            String keyword,
            boolean reportOnly,
            Instant from,
            Instant to) {
        return (root, query, cb) -> {
            List<jakarta.persistence.criteria.Predicate> predicates = new ArrayList<>();
            var settlement = root.join("settlement");
            var agreement = settlement.join("agreement");
            if (user.hasActiveAuthority("STAFF")) {
                predicates.add(cb.equal(cb.lower(agreement.get("classroomReviewerEmail")), user.email().toLowerCase()));
            } else if (!user.hasActiveAuthority("ADMIN")) {
                List<jakarta.persistence.criteria.Predicate> owners = new ArrayList<>();
                if (user.hasActiveAuthority("TUTOR")) {
                    if (user.userId() != null) owners.add(cb.equal(agreement.get("tutorId"), user.userId()));
                    if (!user.email().isBlank()) owners.add(cb.equal(cb.lower(agreement.get("tutorEmail")), user.email().toLowerCase()));
                } else if (user.hasActiveAuthority("STUDENT")) {
                    predicates.add(cb.equal(cb.upper(root.get("complainantRole")), "STUDENT"));
                    if (user.userId() != null) owners.add(cb.equal(agreement.get("studentId"), user.userId()));
                    if (!user.email().isBlank()) owners.add(cb.equal(cb.lower(agreement.get("studentEmail")), user.email().toLowerCase()));
                } else {
                    owners.add(cb.disjunction());
                }
                predicates.add(cb.or(owners.toArray(jakarta.persistence.criteria.Predicate[]::new)));
            }
            if (status != null) predicates.add(cb.equal(root.get("status"), status));
            if (status == null && statusGroup != null && !statusGroup.isBlank()) {
                switch (statusGroup.trim().toUpperCase()) {
                    case "PENDING" -> predicates.add(root.get("status").in(
                            DisputeStatus.OPENING,
                            DisputeStatus.OPEN,
                            DisputeStatus.UNDER_REVIEW,
                            DisputeStatus.RESOLUTION_PENDING,
                            DisputeStatus.FAILED_RETRYABLE));
                    case "RESOLVED" -> predicates.add(root.get("status").in(
                            DisputeStatus.APPROVED,
                            DisputeStatus.REJECTED));
                    case "NEEDS_RESPONSE" -> {
                        predicates.add(cb.equal(root.get("status"), DisputeStatus.OPEN));
                        predicates.add(cb.equal(cb.upper(root.get("complainantRole")), "STUDENT"));
                        predicates.add(cb.isNull(root.get("tutorResponse")));
                    }
                    default -> { }
                }
            }
            if (origin != null && !origin.isBlank() && !"ALL".equalsIgnoreCase(origin)) {
                predicates.add(cb.equal(cb.upper(root.get("complainantRole")), origin.trim().toUpperCase()));
            }
            if (user.hasActiveAuthority("ADMIN") && reviewer != null && !reviewer.isBlank()
                    && !"ALL".equalsIgnoreCase(reviewer)) {
                if ("UNASSIGNED".equalsIgnoreCase(reviewer)) {
                    predicates.add(cb.or(
                            cb.isNull(agreement.get("classroomReviewerEmail")),
                            cb.equal(cb.trim(agreement.get("classroomReviewerEmail")), "")));
                } else {
                    predicates.add(cb.equal(
                            cb.lower(agreement.get("classroomReviewerEmail")),
                            reviewer.trim().toLowerCase()));
                }
            }
            if (reportOnly) predicates.add(cb.isNotNull(root.get("resolvedAt")));
            if (user.hasActiveAuthority("ADMIN") && actor != null && !actor.isBlank()
                    && !"ALL".equalsIgnoreCase(actor)) {
                predicates.add(cb.equal(cb.lower(root.get("resolvedByEmail")), actor.trim().toLowerCase()));
            }
            if (from != null) predicates.add(cb.greaterThanOrEqualTo(root.get("resolvedAt"), from));
            if (to != null) predicates.add(cb.lessThan(root.get("resolvedAt"), to));
            if (keyword != null && !keyword.isBlank()) {
                String trimmed = keyword.trim();
                String pattern = "%" + trimmed.toLowerCase() + "%";
                List<jakarta.persistence.criteria.Predicate> matches = new ArrayList<>();
                matches.add(cb.like(cb.lower(root.get("reason")), pattern));
                matches.add(cb.like(cb.lower(root.get("resolutionReason")), pattern));
                matches.add(cb.like(cb.lower(agreement.get("className")), pattern));
                matches.add(cb.like(cb.lower(agreement.get("studentName")), pattern));
                matches.add(cb.like(cb.lower(agreement.get("studentEmail")), pattern));
                matches.add(cb.like(cb.lower(agreement.get("tutorName")), pattern));
                matches.add(cb.like(cb.lower(agreement.get("tutorEmail")), pattern));
                try {
                    UUID id = UUID.fromString(trimmed);
                    matches.add(cb.equal(root.get("id"), id));
                    matches.add(cb.equal(agreement.get("id"), id));
                } catch (IllegalArgumentException ignored) { }
                try {
                    matches.add(cb.equal(settlement.get("sessionId"), Long.parseLong(trimmed.replace("#", ""))));
                } catch (NumberFormatException ignored) { }
                predicates.add(cb.or(matches.toArray(jakarta.persistence.criteria.Predicate[]::new)));
            }
            return cb.and(predicates.toArray(jakarta.persistence.criteria.Predicate[]::new));
        };
    }

    private AgreementSummaryDto toAgreementSummary(ContractAgreement a) {
        return toAgreementSummary(a, terminationService.activeAgreementIds(List.of(a.getId())).contains(a.getId()));
    }

    private AgreementSummaryDto toAgreementSummary(ContractAgreement a, boolean terminationPending) {
        var confirmedSettlements = settlementRepository.findByAgreementId(a.getId()).stream()
                .filter(s -> s.getStatus() == SettlementStatus.SETTLED
                        || s.getStatus() == SettlementStatus.REFUNDED)
                .toList();
        long settled = confirmedSettlements.size();
        boolean onchainFunded = hasConfirmedFundingEvent(a);
        BigInteger released = onchainFunded ? confirmedSettlements.stream()
                .map(s -> zeroIfNull(s.getTutorAmount()).add(zeroIfNull(s.getPlatformAmount())))
                .reduce(BigInteger.ZERO, BigInteger::add) : BigInteger.ZERO;
        BigInteger refunded = onchainFunded ? confirmedSettlements.stream()
                .map(s -> zeroIfNull(s.getStudentRefundAmount()))
                .reduce(BigInteger.ZERO, BigInteger::add) : BigInteger.ZERO;
        BigInteger remaining = onchainFunded ? a.getTotalAmountUsdcUnits().subtract(confirmedSettlements.stream()
                .map(SessionSettlement::getAmount).reduce(BigInteger.ZERO, BigInteger::add)).max(BigInteger.ZERO)
                : BigInteger.ZERO;
        if (a.getStatus() == ContractAgreementStatus.CANCELLED || a.getStatus() == ContractAgreementStatus.COMPLETED) {
            if (onchainFunded && a.getStatus() == ContractAgreementStatus.CANCELLED) refunded = refunded.add(remaining);
            remaining = BigInteger.ZERO;
        }
        boolean legacyUnreconciled = isLegacyUnreconciled(a, onchainFunded);
        boolean settlementEligible = a.getStatus() == ContractAgreementStatus.ACTIVE && onchainFunded;

        String studentEmail = a.getStudentEmail();
        if (studentEmail == null || studentEmail.isBlank()) {
            studentEmail = extractStudentEmail(a);
        }

        String tutorEmail = a.getTutorEmail();
        if (tutorEmail == null || tutorEmail.isBlank()) {
            tutorEmail = a.getClassroomReviewerEmail();
        }

        String studentName = a.getStudentName();
        if (studentName != null && (studentName.isBlank() || studentName.contains("@") || studentName.startsWith("Học viên #"))) {
            studentName = null;
        }

        String tutorName = a.getTutorName();
        if (tutorName != null && (tutorName.isBlank() || tutorName.contains("@") || tutorName.startsWith("Gia sư #"))) {
            tutorName = null;
        }

        String className = a.getClassName();
        if (className == null || className.isBlank()) {
            className = "Lớp học #" + a.getClassroomId();
        }

        return new AgreementSummaryDto(
                a.getId().toString(),
                a.getOnchainAgreementId(),
                a.getClassroomId(),
                className,
                a.getStudentId(),
                studentName,
                studentEmail,
                a.getStudentPhone(),
                a.getTutorId(),
                tutorName,
                tutorEmail,
                a.getTutorPhone(),
                a.getStudentWallet(),
                a.getTutorWallet(),
                a.getPlatformWallet(),
                a.getTokenSymbol(),
                toUsdc(a.getTotalAmountUsdcUnits(), a.getTokenDecimals()),
                toUsdc(a.getPricePerSessionUsdcUnits(), a.getTokenDecimals()),
                a.getTotalSessions(),
                (int) settled,
                a.getStatus().name(),
                a.getCreatedAt() != null ? a.getCreatedAt().format(DateTimeFormatter.ISO_OFFSET_DATE_TIME) : null,
                a.getPaymentDeadline() != null ? a.getPaymentDeadline().format(DateTimeFormatter.ISO_OFFSET_DATE_TIME) : null,
                a.getChainId(),
                a.getEscrowContractAddress(),
                a.getClassroomReviewerEmail(),
                onchainFunded,
                legacyUnreconciled,
                settlementEligible,
                terminationPending,
                toUsdc(remaining, a.getTokenDecimals()),
                toUsdc(released, a.getTokenDecimals()),
                toUsdc(refunded, a.getTokenDecimals()),
                onchainFunded ? escrowPaymentRepository.findByAgreementId(a.getId()).map(EscrowPayment::getFundTxHash).orElse(null) : null
        );
    }

    private boolean hasConfirmedFundingEvent(ContractAgreement agreement) {
        return operationalFundingPolicy.isFunded(agreement);
    }

    private static boolean usableWallet(String wallet) {
        return wallet != null && wallet.matches("0x[0-9a-fA-F]{40}")
                && !wallet.equalsIgnoreCase("0x" + "0".repeat(40));
    }

    private static BigInteger zeroIfNull(BigInteger value) { return value == null ? BigInteger.ZERO : value; }

    private boolean isLegacyUnreconciled(ContractAgreement agreement, boolean onchainFunded) {
        return agreement.isLegacyExcluded() || !onchainFunded
                && (agreement.getStatus() == ContractAgreementStatus.ACTIVE
                || agreement.getStatus() == ContractAgreementStatus.COMPLETED);
    }

    private boolean isSettlementEligible(ContractAgreement agreement) {
        return agreement.getStatus() == ContractAgreementStatus.ACTIVE && hasConfirmedFundingEvent(agreement);
    }

    private void requireSettlementEligible(ContractAgreement agreement) {
        if (!isSettlementEligible(agreement)) {
            throw new ResponseStatusException(
                    org.springframework.http.HttpStatus.CONFLICT,
                    "Agreement is not backed by a confirmed on-chain AgreementFunded event and cannot be settled.");
        }
    }

    private void requireOperationalFundingForActiveAgreement(ContractAgreement agreement) {
        if ((agreement.getStatus() == ContractAgreementStatus.ACTIVE
                || agreement.getStatus() == ContractAgreementStatus.COMPLETED)
                && !hasConfirmedFundingEvent(agreement)) {
            throw new ResponseStatusException(
                    org.springframework.http.HttpStatus.CONFLICT,
                    "Legacy unreconciled agreement is audit-only and cannot execute blockchain lifecycle actions.");
        }
    }

    private AgreementDetailDto toAgreementDetail(ContractAgreement a) {
        AgreementSummaryDto summary = toAgreementSummary(a);
        var terminationResult = iuh.fit.contract_service.service.StudentTerminationEligibilityPolicy
                .evaluate(a, OffsetDateTime.now(java.time.ZoneOffset.UTC));
        var terminationEligibility = new TerminationEligibilityDto(
                terminationResult.eligible(),
                terminationResult.code(),
                terminationResult.message(),
                terminationResult.firstSessionEnd() != null ? terminationResult.firstSessionEnd().toString() : null);
        TrialDetailDto trialDto = null;
        if (agreementTrialRepository != null) {
            var trialOpt = agreementTrialRepository.findByAgreementId(a.getId());
            if (trialOpt.isPresent()) {
                var trial = trialOpt.get();
                OffsetDateTime serverNow = OffsetDateTime.now(java.time.ZoneOffset.UTC);
                boolean canOptOut = serverNow.isBefore(trial.getTrialDeadline())
                        && trial.getStatus() == iuh.fit.contract_service.enums.TrialStatus.DECISION_OPEN
                        && a.getStatus() == ContractAgreementStatus.ACTIVE;

                BigInteger pricePerSession = a.getPricePerSessionUsdcUnits() != null ? a.getPricePerSessionUsdcUnits() : BigInteger.ZERO;
                int remainingSessions = Math.max(0, a.getTotalSessions() - trial.getTrialSessionSequence());
                BigInteger estimatedUnusedRefund = pricePerSession.multiply(BigInteger.valueOf(remainingSessions));

                trialDto = new TrialDetailDto(
                        trial.getStatus().name(),
                        trial.getTrialDeadline() != null ? trial.getTrialDeadline().toString() : null,
                        serverNow.toString(),
                        canOptOut,
                        estimatedUnusedRefund.toString(),
                        "0",
                        estimatedUnusedRefund.toString(),
                        true,
                        trial.getTrialSessionSequence(),
                        trial.getNextSessionSequence()
                );
            }
        }
        return new AgreementDetailDto(summary, a.getTermsHash(), a.getContractVersion(), a.getTotalPriceVnd(), trialDto,
                terminationEligibility);
    }

    private SettlementDto toSettlementDto(SessionSettlement s, short decimals) {
        return new SettlementDto(
                s.getId().toString(),
                s.getSessionId(),
                s.getOnchainSessionId(),
                s.getOutcome() != null ? s.getOutcome().name() : null,
                toUsdc(s.getAmount(), decimals),
                toUsdc(s.getTutorAmount(), decimals),
                toUsdc(s.getPlatformAmount(), decimals),
                toUsdc(s.getStudentRefundAmount(), decimals),
                s.getStatus() != null ? s.getStatus().name() : null,
                s.getProposeTxHash(),
                s.getFinalizeTxHash(),
                s.getDisputeDeadline() != null ? s.getDisputeDeadline().format(DateTimeFormatter.ISO_OFFSET_DATE_TIME) : null,
                s.getCreatedAt() != null ? s.getCreatedAt().format(DateTimeFormatter.ISO_OFFSET_DATE_TIME) : null,
                s.getUpdatedAt() != null ? s.getUpdatedAt().format(DateTimeFormatter.ISO_OFFSET_DATE_TIME) : null
        );
    }

    private SettlementDto toSettlementDto(SessionSettlement s) {
        short decimals = (s.getAgreement() != null) ? s.getAgreement().getTokenDecimals() : (short) 6;
        return toSettlementDto(s, decimals);
    }

    static SettlementOutcome resolveAttendanceOutcome(Map<Long, String> outcomeByStudent, Long studentId) {
        String value = outcomeByStudent.get(studentId);
        if (value == null || value.isBlank()) {
            return SettlementOutcome.TUTOR_ABSENT;
        }
        try {
            return SettlementOutcome.valueOf(value.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            return SettlementOutcome.TUTOR_ABSENT;
        }
    }

    private BlockchainTxDto toTxDto(BlockchainTransaction t) {
        return new BlockchainTxDto(
                t.getId().toString(),
                t.getAction(),
                t.getTransactionHash(),
                t.getStatus().name(),
                t.getBlockNumber(),
                t.getReceiptStatus(),
                t.getAgreementId() != null ? t.getAgreementId().toString() : null,
                t.getSettlementId() != null ? t.getSettlementId().toString() : null,
                t.getChainId(),
                t.getCreatedAt() != null ? t.getCreatedAt().format(DateTimeFormatter.ISO_OFFSET_DATE_TIME) : null,
                t.getUpdatedAt() != null ? t.getUpdatedAt().format(DateTimeFormatter.ISO_OFFSET_DATE_TIME) : null,
                t.getErrorMessage()
        );
    }

    private AdminSettlementDetailDto toAdminSettlementDetailDto(SessionSettlement s) {
        return toAdminSettlementDetailDto(s, null);
    }

    private AdminSettlementDetailDto toAdminSettlementDetailDto(SessionSettlement s, Map<UUID, ContractAgreement> agreementMap) {
        ContractAgreement a = null;
        if (s.getAgreement() != null && s.getAgreement().getId() != null && agreementMap != null) {
            a = agreementMap.get(s.getAgreement().getId());
        }
        if (a == null) {
            try {
                a = s.getAgreement();
            } catch (Exception ignored) {}
        }
        short decimals = (a != null) ? a.getTokenDecimals() : (short) 6;
        String className = (a != null && a.getClassName() != null && !a.getClassName().isBlank())
                ? a.getClassName()
                : (a != null ? "Lớp học #" + a.getClassroomId() : "N/A");
        Long classroomId = (a != null) ? a.getClassroomId() : null;
        Long studentId = (a != null) ? a.getStudentId() : null;
        String studentName = (a != null) ? a.getStudentName() : null;
        Long tutorId = (a != null) ? a.getTutorId() : null;
        String tutorName = (a != null) ? a.getTutorName() : null;

        return new AdminSettlementDetailDto(
                s.getId().toString(),
                a != null ? a.getId().toString() : (s.getAgreement() != null ? s.getAgreement().getId().toString() : null),
                classroomId,
                className,
                studentId,
                studentName,
                tutorId,
                tutorName,
                s.getSessionId(),
                s.getOnchainSessionId(),
                s.getOutcome() != null ? s.getOutcome().name() : null,
                toUsdc(s.getAmount(), decimals),
                toUsdc(s.getTutorAmount(), decimals),
                toUsdc(s.getPlatformAmount(), decimals),
                toUsdc(s.getStudentRefundAmount(), decimals),
                s.getStatus() != null ? s.getStatus().name() : null,
                s.getProposeTxHash(),
                s.getFinalizeTxHash(),
                s.getDisputeDeadline() != null ? s.getDisputeDeadline().format(DateTimeFormatter.ISO_OFFSET_DATE_TIME) : null,
                s.getCreatedAt() != null ? s.getCreatedAt().format(DateTimeFormatter.ISO_OFFSET_DATE_TIME) : null,
                s.getUpdatedAt() != null ? s.getUpdatedAt().format(DateTimeFormatter.ISO_OFFSET_DATE_TIME) : null
        );
    }

    private DisputeSummaryDto toDisputeDto(Dispute d, ContractUserPrincipal viewer) {
        SessionSettlement s = d.getSettlement();
        ContractAgreement a = s != null ? s.getAgreement() : null;
        java.time.Instant now = java.time.Instant.now();
        java.time.Instant tutorResponseDeadline = disputeWorkflowService.getTutorResponseDeadline(d);
        List<DisputeEvidence> evidence = disputeEvidenceRepository.findByDisputeId(d.getId());
        DisputeEvidence studentEvidence = latestEvidenceForRole(evidence, "STUDENT");
        boolean canViewTutorSubmission = viewer != null
                && (viewer.hasActiveAuthority("TUTOR")
                || viewer.hasActiveAuthority("STAFF")
                || viewer.hasActiveAuthority("ADMIN"));
        DisputeEvidence tutorEvidence = canViewTutorSubmission ? latestEvidenceForRole(evidence, "TUTOR") : null;
        List<DisputeEvidenceDto> visibleEvidence = evidence.stream()
                .filter(item -> "STUDENT".equalsIgnoreCase(item.getSubmittedByRole()) || canViewTutorSubmission)
                .sorted(Comparator.comparing(DisputeEvidence::getCreatedAt))
                .map(this::toDisputeEvidenceDto)
                .toList();
        return new DisputeSummaryDto(
                d.getId().toString(),
                a != null ? a.getId().toString() : null,
                a != null ? a.getOnchainAgreementId() : null,
                s != null ? s.getId().toString() : null,
                s != null ? s.getSessionId() : null,
                d.getComplainantId(), d.getComplainantRole(), d.getType(), d.getReason(),
                d.getStatus() != null ? d.getStatus().name() : null,
                d.getSubmittedAt() != null ? d.getSubmittedAt().toString() : null,
                d.getResolution(),
                d.getResolutionReason(),
                d.getResolvedByEmail(),
                d.getResolvedByRole(),
                d.getResolvedAt() != null ? d.getResolvedAt().toString() : null,
                d.getOpenTxHash(), d.getResolveTxHash(), canViewTutorSubmission ? d.getTutorResponse() : null,
                canViewTutorSubmission && d.getTutorRespondedAt() != null ? d.getTutorRespondedAt().toString() : null,
                tutorResponseDeadline != null ? tutorResponseDeadline.toString() : null,
                disputeWorkflowService.isTutorResponseWindowOpen(d, now),
                disputeWorkflowService.isReadyForResolution(d, now),
                studentEvidence != null ? studentEvidence.getObjectKey() : null,
                studentEvidence != null ? studentEvidence.getContentType() : null,
                studentEvidence != null ? studentEvidence.getSha256() : null,
                tutorEvidence != null ? tutorEvidence.getObjectKey() : null,
                tutorEvidence != null ? tutorEvidence.getContentType() : null,
                tutorEvidence != null ? tutorEvidence.getSha256() : null,
                a != null ? a.getStudentWallet() : null,
                a != null ? a.getTutorWallet() : null,
                a != null ? a.getClassroomReviewerEmail() : null,
                s != null && s.getDisputeDeadline() != null ? s.getDisputeDeadline().format(DateTimeFormatter.ISO_OFFSET_DATE_TIME) : null,
                d.getCreatedAt() != null ? d.getCreatedAt().toString() : null,
                visibleEvidence,
                a != null ? a.getClassroomId() : null,
                a != null ? a.getClassName() : null,
                a != null ? a.getStudentName() : null,
                a != null ? a.getStudentEmail() : null,
                a != null ? a.getTutorName() : null,
                a != null ? a.getTutorEmail() : null,
                a != null && a.getPricePerSessionUsdcUnits() != null ? toUsdc(a.getPricePerSessionUsdcUnits(), a.getTokenDecimals()) : null,
                d.getEscalationStatus() != null ? d.getEscalationStatus().name() : "NONE",
                d.getEscalationReason(), d.getEscalatedByEmail(),
                d.getEscalatedAt() != null ? d.getEscalatedAt().toString() : null,
                d.getEscalationHandledByEmail(),
                d.getEscalationHandledAt() != null ? d.getEscalationHandledAt().toString() : null,
                d.getEscalationReturnReason()
        );
    }

    private DisputeEvidenceDto toDisputeEvidenceDto(DisputeEvidence evidence) {
        return new DisputeEvidenceDto(
                evidence.getId().toString(),
                evidence.getSubmittedByRole(),
                evidence.getObjectKey(),
                evidence.getContentType(),
                evidence.getSha256(),
                evidence.getCreatedAt() != null ? evidence.getCreatedAt().toString() : null);
    }

    private DisputeEvidence latestEvidenceForRole(List<DisputeEvidence> evidence, String role) {
        return evidence.stream()
                .filter(item -> role.equalsIgnoreCase(item.getSubmittedByRole()))
                .max(Comparator.comparing(DisputeEvidence::getCreatedAt))
                .orElse(null);
    }

    private double toUsdc(BigInteger units, short decimals) {
        if (units == null) return 0.0;
        BigDecimal bd = new BigDecimal(units);
        BigDecimal divisor = BigDecimal.TEN.pow(decimals);
        return bd.divide(divisor, 4, java.math.RoundingMode.HALF_UP).doubleValue();
    }

    // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    // DTOs
    // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    public record AgreementSummaryDto(
            String id, String onchainAgreementId,
            Long classroomId, String className,
            Long studentId, String studentName, String studentEmail, String studentPhone,
            Long tutorId, String tutorName, String tutorEmail, String tutorPhone,
            String studentWallet, String tutorWallet, String platformWallet,
            String tokenSymbol,
            double totalAmountUsdc, double pricePerSessionUsdc,
            int totalSessions, int settledSessions,
            String status, String createdAt, String paymentDeadline,
            Long chainId, String escrowContractAddress, String classroomReviewerEmail,
            boolean onchainFunded, boolean legacyUnreconciled, boolean settlementEligible, boolean terminationPending,
            double remainingDeposit,
            double releasedAmountUsdc, double refundedAmountUsdc, String fundedTxHash) {}

    public record TrialDetailDto(
            String trialStatus,
            String trialDeadline,
            String serverNow,
            boolean canOptOut,
            String estimatedUnusedRefundUnits,
            String estimatedTrialSessionRefundUnits,
            String estimatedTotalStudentReceiptUnits,
            boolean refundEstimateOnly,
            Integer trialSessionSequence,
            Integer nextSessionSequence
    ) {}

    public record TerminationEligibilityDto(
            boolean eligible,
            String code,
            String message,
            String firstSessionEnd
    ) {}

    public record AgreementDetailDto(
            AgreementSummaryDto summary,
            String termsHash, Integer contractVersion, BigDecimal totalPriceVnd,
            TrialDetailDto trial,
            TerminationEligibilityDto terminationEligibility) {
        public AgreementDetailDto(AgreementSummaryDto summary, String termsHash, Integer contractVersion, BigDecimal totalPriceVnd) {
            this(summary, termsHash, contractVersion, totalPriceVnd, null, null);
        }
    }

    public record SettlementDto(
            String id, Long sessionId, String onchainSessionId,
            String outcome, double amountUsdc,
            double tutorAmountUsdc, double platformAmountUsdc, double studentRefundUsdc,
            String status,
            String proposeTxHash, String finalizeTxHash,
            String disputeDeadline, String createdAt, String updatedAt) {}

    public record BlockchainTxDto(
            String id, String action, String transactionHash, String status,
            Long blockNumber, Short receiptStatus,
            String agreementId, String settlementId, Long chainId,
            String createdAt, String updatedAt, String errorMessage) {}

    public record DisputeSummaryDto(
            String id, String agreementId, String onchainAgreementId,
            String settlementId, Long sessionId,
            Long complainantId, String complainantRole, String type, String reason, String status,
            String submittedAt, String resolution, String resolutionReason,
            String resolvedByEmail, String resolvedByRole, String resolvedAt,
            String openTxHash, String resolveTxHash, String tutorResponse, String tutorRespondedAt,
            String tutorResponseDeadline, boolean tutorResponseWindowOpen, boolean readyForResolution,
            String studentEvidenceObjectKey, String studentEvidenceContentType, String studentEvidenceSha256,
            String tutorEvidenceObjectKey, String tutorEvidenceContentType, String tutorEvidenceSha256,
            String studentWallet, String tutorWallet, String classroomReviewerEmail,
            String disputeDeadline, String createdAt,
            List<DisputeEvidenceDto> evidenceItems,
            Long classroomId, String className,
            String studentName, String studentEmail,
            String tutorName, String tutorEmail,
            Double sessionPriceUsdc,
            String escalationStatus, String escalationReason, String escalatedByEmail, String escalatedAt,
            String escalationHandledByEmail, String escalationHandledAt, String escalationReturnReason) {}

    public record DisputeEvidenceDto(
            String id,
            String submittedByRole,
            String objectKey,
            String contentType,
            String sha256,
            String createdAt) {}

    public record ResolveDisputeRequest(boolean approved, String reason) {}

    public record AdminFinancialOverviewDto(
            double totalEscrowFundedUsdc,
            double totalTutorPaidUsdc,
            double totalPlatformFeeUsdc,
            double totalStudentRefundedUsdc,
            double totalSessionRefundedUsdc,
            double totalTerminationRefundedUsdc,
            double totalEscrowLockedUsdc,
            int totalActiveAgreements,
            int totalSettledSessions,
            int totalPendingSessions,
            int totalDisputedSessions,
            int totalCompletedTerminationItems,
            String platformWallet,
            String escrowContractAddress,
            Long chainId
    ) {}

    public record AdminSettlementDetailDto(
            String id,
            String agreementId,
            Long classroomId,
            String className,
            Long studentId,
            String studentName,
            Long tutorId,
            String tutorName,
            Long sessionId,
            String onchainSessionId,
            String outcome,
            double amountUsdc,
            double tutorAmountUsdc,
            double platformAmountUsdc,
            double studentRefundUsdc,
            String status,
            String proposeTxHash,
            String finalizeTxHash,
            String disputeDeadline,
            String createdAt,
            String updatedAt
    ) {}

    private static double roundFourDecimals(double val) {
        return Math.round(val * 10000.0) / 10000.0;
    }

}
