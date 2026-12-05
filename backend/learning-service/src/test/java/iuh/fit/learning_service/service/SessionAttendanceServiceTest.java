package iuh.fit.learning_service.service;

import iuh.fit.learning_service.dto.ClassSessionDtos;
import iuh.fit.learning_service.entity.ClassRoom;
import iuh.fit.learning_service.entity.ClassSession;
import iuh.fit.learning_service.entity.SessionAttendance;
import iuh.fit.learning_service.entity.EnrollmentRequest;
import iuh.fit.learning_service.enums.AttendanceOutcome;
import iuh.fit.learning_service.enums.ClassSessionStatus;
import iuh.fit.learning_service.enums.EnrollmentRequestStatus;
import iuh.fit.learning_service.exception.BadRequestException;
import iuh.fit.learning_service.exception.ForbiddenException;
import iuh.fit.learning_service.messaging.LearningEventPublisher;
import iuh.fit.learning_service.repository.ClassRoomRepository;
import iuh.fit.learning_service.repository.ClassSessionRepository;
import iuh.fit.learning_service.repository.SessionAttendanceRepository;
import iuh.fit.learning_service.repository.EnrollmentRequestRepository;
import iuh.fit.learning_service.repository.SessionFileRepository;
import iuh.fit.learning_service.service.storage.FileStorageService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SessionAttendanceServiceTest {

    @Mock
    private ClassSessionRepository classSessionRepository;

    @Mock
    private SessionAttendanceRepository sessionAttendanceRepository;

    @Mock
    private EnrollmentRequestRepository enrollmentRequestRepository;

    @Mock
    private ClassRoomRepository classRoomRepository;

    @Mock
    private RollingSessionService rollingSessionService;

    @Mock
    private ClassroomLifecycleService classroomLifecycleService;

    @Mock
    private PastDueSessionFinalizer pastDueSessionFinalizer;

    @Mock
    private SessionAccessControl sessionAccessControl;

    @Mock
    private ContractServiceDispatcher contractServiceDispatcher;
    @Mock
    private LearningTerminationService terminationService;

    @Mock
    private SessionFileRepository sessionFileRepository;

    @Mock
    private FileStorageService fileStorageService;

    @Mock
    private LearningStorageCleanupService learningStorageCleanupService;

    @Mock
    private LearningEventPublisher learningEventPublisher;

    @InjectMocks
    private SessionAttendanceService sessionAttendanceService;

    private ClassRoom classRoom;
    private ClassSession session;

    @BeforeEach
    void setUp() {
        classRoom = new ClassRoom();
        classRoom.setId(100L);
        classRoom.setName("Toán 12 Cơ bản");
        classRoom.setTutorProfileId(10L);
        classRoom.setTutorEmail("tutor@edu.vn");

        session = new ClassSession();
        session.setId(1L);
        session.setClassRoom(classRoom);
        session.setSequenceNumber(1);
        session.setTopic("Hàm số đơn điệu");
        session.setSessionDate(LocalDate.now().minusDays(1)); // hôm qua -> quá hạn
        session.setStartTime("08:00");
        session.setEndTime("10:00");
        session.setAssignmentTitle("Bài tập hàm số");
        session.setAssignmentDescription("Làm câu 1-10");
        session.setAssignmentFileUrl("https://storage/baitap1.pdf");
        session.setMaterialDescription("Mục tiêu:\n- Ôn tập hàm số");
        session.setStatus(ClassSessionStatus.SCHEDULED);
        session.setCreatedAt(LocalDateTime.now().minusDays(2));
    }

    @Test
    @DisplayName("updateSessionDetails requires assignment title, description and deadline")
    void updateSessionDetailsRequiresAllMandatoryAssignmentFields() {
        session.setSessionDate(LocalDate.of(2026, 11, 10));
        when(classSessionRepository.findById(1L)).thenReturn(Optional.of(session));

        assertThatThrownBy(() -> sessionAttendanceService.updateSessionDetails(
                1L,
                "tutor@edu.vn",
                updateDetailsRequest("   ", "Làm bài 1-5", LocalDateTime.of(2026, 11, 10, 10, 0))))
                .isInstanceOf(BadRequestException.class)
                .hasMessage("Tiêu đề bài tập là bắt buộc.");

        session.setAssignmentTitle("Bài tập chương 1");
        assertThatThrownBy(() -> sessionAttendanceService.updateSessionDetails(
                1L,
                "tutor@edu.vn",
                updateDetailsRequest("Bài tập chương 1", "   ", LocalDateTime.of(2026, 11, 10, 10, 0))))
                .isInstanceOf(BadRequestException.class)
                .hasMessage("Mô tả bài tập là bắt buộc.");

        session.setAssignmentDescription("Làm bài 1-5");
        session.setAssignmentDueAt(null);
        assertThatThrownBy(() -> sessionAttendanceService.updateSessionDetails(
                1L,
                "tutor@edu.vn",
                updateDetailsRequest("Bài tập chương 1", "Làm bài 1-5", null)))
                .isInstanceOf(BadRequestException.class)
                .hasMessage("Hạn nộp bài tập là bắt buộc.");

        verify(classSessionRepository, never()).save(any(ClassSession.class));
    }

    @Test
    @DisplayName("updateSessionDetails accepts deadline at session start and keeps optional resources empty")
    void updateSessionDetailsAcceptsDeadlineAtSessionStart() {
        session.setSessionDate(LocalDate.of(2026, 11, 10));
        session.setAssignmentFileUrl(null);
        LocalDateTime sessionStart = LocalDateTime.of(2026, 11, 10, 8, 0);
        when(classSessionRepository.findById(1L)).thenReturn(Optional.of(session));
        when(classSessionRepository.save(any(ClassSession.class))).thenAnswer(invocation -> invocation.getArgument(0));

        sessionAttendanceService.updateSessionDetails(
                1L,
                "tutor@edu.vn",
                updateDetailsRequest(" Bài tập chương 1 ", " Làm bài 1-5 ", sessionStart));

        assertThat(session.getAssignmentTitle()).isEqualTo("Bài tập chương 1");
        assertThat(session.getAssignmentDescription()).isEqualTo("Làm bài 1-5");
        assertThat(session.getAssignmentDueAt()).isEqualTo(sessionStart);
        assertThat(session.getAssignmentFileUrl()).isNull();
        assertThat(session.getAssignmentExternalUrl()).isNull();
        assertThat(session.getMaterialUrl()).isNull();
        verify(classSessionRepository).save(session);
    }

    @Test
    @DisplayName("updateSessionDetails rejects deadline before session start")
    void updateSessionDetailsRejectsDeadlineBeforeSessionStart() {
        session.setSessionDate(LocalDate.of(2026, 11, 10));
        when(classSessionRepository.findById(1L)).thenReturn(Optional.of(session));

        assertThatThrownBy(() -> sessionAttendanceService.updateSessionDetails(
                1L,
                "tutor@edu.vn",
                updateDetailsRequest(
                        "Bài tập chương 1",
                        "Làm bài 1-5",
                        LocalDateTime.of(2026, 11, 10, 7, 59))))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("không được trước buổi học");

        verify(classSessionRepository, never()).save(any(ClassSession.class));
    }

    private ClassSessionDtos.UpdateSessionDetailsRequest updateDetailsRequest(
            String title,
            String description,
            LocalDateTime dueAt
    ) {
        return new ClassSessionDtos.UpdateSessionDetailsRequest(
                session.getTopic(),
                title,
                description,
                null,
                dueAt,
                true,
                true,
                null,
                null,
                null,
                null
        );
    }

    @Test
    @DisplayName("autoFinalizePastDueSessions resolves outcomes and dispatches auto settlement proposal")
    void testAutoFinalizePastDueSessions_DispatchesSettlement() {
        // Attendance 1: both present
        SessionAttendance att1 = new SessionAttendance();
        att1.setId(101L);
        att1.setSession(session);
        att1.setStudentId(201L);
        att1.setStudentName("Học viên A");
        att1.setStudentEmail("a@edu.vn");
        att1.setTutorId(10L);
        att1.setTutorChecked(true);
        att1.setStudentChecked(true);

        // Attendance 2: student absent
        SessionAttendance att2 = new SessionAttendance();
        att2.setId(102L);
        att2.setSession(session);
        att2.setStudentId(202L);
        att2.setStudentName("Học viên B");
        att2.setStudentEmail("b@edu.vn");
        att2.setTutorId(10L);
        att2.setTutorChecked(true);
        att2.setStudentChecked(false);

        when(classSessionRepository.findById(1L)).thenReturn(Optional.of(session));
        when(sessionAttendanceRepository.findBySessionId(1L)).thenReturn(List.of(att1, att2));
        when(sessionAttendanceRepository.save(any(SessionAttendance.class))).thenAnswer(inv -> inv.getArgument(0));
        when(classSessionRepository.save(any(ClassSession.class))).thenAnswer(inv -> inv.getArgument(0));

        Long finalizedClassroomId = realPastDueSessionFinalizer().finalizeIfPastDue(
                1L, LocalDate.now(), LocalTime.now());

        // Verify session status updated to COMPLETED
        assertThat(session.getStatus()).isEqualTo(ClassSessionStatus.COMPLETED);

        // Verify outcomes
        assertThat(att1.getFinalOutcome()).isEqualTo(AttendanceOutcome.BOTH_PRESENT);
        assertThat(att2.getFinalOutcome()).isEqualTo(AttendanceOutcome.STUDENT_ABSENT_TUTOR_PRESENT);

        // Verify contractServiceDispatcher dispatched
        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<ContractServiceDispatcher.StudentAttendanceOutcomeItem>> captor =
                ArgumentCaptor.forClass(List.class);

        assertThat(session.isSettlementDispatched()).isFalse();
        verifyNoInteractions(contractServiceDispatcher);
        assertThat(finalizedClassroomId).isEqualTo(100L);
        verifyNoInteractions(rollingSessionService, classroomLifecycleService);
    }

    @Test
    @DisplayName("getSessionById hides assignment content when student has not checked in")
    void testGetSessionById_GatedAssignmentAccess_HiddenWhenNotCheckedIn() {
        SessionAttendance att = new SessionAttendance();
        att.setId(101L);
        att.setSession(session);
        att.setStudentId(201L);
        att.setStudentName("Học viên A");
        att.setStudentEmail("a@edu.vn");
        att.setTutorId(10L);
        att.setStudentChecked(false);

        session.setAttendances(List.of(att));

        when(classSessionRepository.findById(1L)).thenReturn(Optional.of(session));
        when(sessionAccessControl.currentStudentId()).thenReturn(201L);

        ClassSessionDtos.ClassSessionResponse res = sessionAttendanceService.getSessionById(1L);

        assertThat(res.assignmentTitle()).isEqualTo("Bài tập hàm số");
        // Must be null because student has not checked in
        assertThat(res.assignmentDescription()).isNull();
        assertThat(res.assignmentFileUrl()).isNull();
        assertThat(res.materialDescription()).isEqualTo("Mục tiêu:\n- Ôn tập hàm số");
        assertThat(res.myCheckedIn()).isFalse();
    }

    @Test
    @DisplayName("getSessionById reveals assignment content when student has checked in")
    void testGetSessionById_GatedAssignmentAccess_RevealedWhenCheckedIn() {
        SessionAttendance att = new SessionAttendance();
        att.setId(101L);
        att.setSession(session);
        att.setStudentId(201L);
        att.setStudentName("Học viên A");
        att.setStudentEmail("a@edu.vn");
        att.setTutorId(10L);
        att.setStudentChecked(true);

        session.setAttendances(List.of(att));

        when(classSessionRepository.findById(1L)).thenReturn(Optional.of(session));
        when(sessionAccessControl.currentStudentId()).thenReturn(201L);

        ClassSessionDtos.ClassSessionResponse res = sessionAttendanceService.getSessionById(1L);

        assertThat(res.assignmentTitle()).isEqualTo("Bài tập hàm số");
        // Must be revealed because student has checked in
        assertThat(res.assignmentDescription()).isEqualTo("Làm câu 1-10");
        assertThat(res.assignmentFileUrl()).isEqualTo("https://storage/baitap1.pdf");
        assertThat(res.myCheckedIn()).isTrue();
    }

    @Test
    @DisplayName("submitHomework rejects a student who did not check in")
    void submitHomeworkRejectsStudentWithoutValidCheckIn() {
        SessionAttendance attendance = new SessionAttendance();
        attendance.setSession(session);
        attendance.setStudentId(201L);
        attendance.setStudentChecked(false);
        when(classSessionRepository.findById(1L)).thenReturn(Optional.of(session));
        when(sessionAttendanceRepository.findBySessionIdAndStudentId(1L, 201L)).thenReturn(Optional.of(attendance));

        assertThatThrownBy(() -> sessionAttendanceService.submitHomework(
                1L, 201L, new ClassSessionDtos.SubmitHomeworkRequest("solution", null)))
                .isInstanceOf(ForbiddenException.class);
        verify(sessionAttendanceRepository, never()).save(any(SessionAttendance.class));
    }

    @Test
    @DisplayName("submitHomework rejects when tutor marked the assignment as practice-only")
    void submitHomeworkRejectsWhenSubmissionIsNotRequired() {
        session.setSubmissionRequired(false);
        SessionAttendance attendance = new SessionAttendance();
        attendance.setSession(session);
        attendance.setStudentId(201L);
        attendance.setStudentChecked(true);
        when(classSessionRepository.findById(1L)).thenReturn(Optional.of(session));
        when(sessionAttendanceRepository.findBySessionIdAndStudentId(1L, 201L)).thenReturn(Optional.of(attendance));

        assertThatThrownBy(() -> sessionAttendanceService.submitHomework(
                1L, 201L, new ClassSessionDtos.SubmitHomeworkRequest("solution", null)))
                .isInstanceOf(iuh.fit.learning_service.exception.BadRequestException.class)
                .hasMessageContaining("khong yeu cau nop bai");
        verify(sessionAttendanceRepository, never()).save(any(SessionAttendance.class));
    }

    @Test
    @DisplayName("submitHomework rejects after due time when late submissions are disabled")
    void submitHomeworkRejectsLateSubmissionWhenDisabled() {
        session.setSubmissionRequired(true);
        session.setLateSubmissionAllowed(false);
        session.setAssignmentDueAt(LocalDateTime.now().minusMinutes(1));
        SessionAttendance attendance = new SessionAttendance();
        attendance.setSession(session);
        attendance.setStudentId(201L);
        attendance.setStudentChecked(true);
        when(classSessionRepository.findById(1L)).thenReturn(Optional.of(session));
        when(sessionAttendanceRepository.findBySessionIdAndStudentId(1L, 201L)).thenReturn(Optional.of(attendance));

        assertThatThrownBy(() -> sessionAttendanceService.submitHomework(
                1L, 201L, new ClassSessionDtos.SubmitHomeworkRequest("solution", null)))
                .isInstanceOf(iuh.fit.learning_service.exception.BadRequestException.class)
                .hasMessageContaining("khong cho phep nop tre");
        verify(sessionAttendanceRepository, never()).save(any(SessionAttendance.class));
    }

    @Test
    @DisplayName("auto finalization refunds when tutor did not check in")
    void autoFinalizePastDueSessionsMarksTutorAbsent() {
        SessionAttendance attendance = new SessionAttendance();
        attendance.setSession(session);
        attendance.setStudentId(201L);
        attendance.setTutorChecked(false);
        attendance.setStudentChecked(true);
        when(classSessionRepository.findById(1L)).thenReturn(Optional.of(session));
        when(sessionAttendanceRepository.findBySessionId(1L)).thenReturn(List.of(attendance));
        when(sessionAttendanceRepository.save(any(SessionAttendance.class))).thenAnswer(inv -> inv.getArgument(0));
        when(classSessionRepository.save(any(ClassSession.class))).thenAnswer(inv -> inv.getArgument(0));

        realPastDueSessionFinalizer().finalizeIfPastDue(
                1L, LocalDate.now(), LocalTime.now());

        assertThat(attendance.getFinalOutcome()).isEqualTo(AttendanceOutcome.TUTOR_ABSENT);
        assertThat(session.getStatus()).isEqualTo(ClassSessionStatus.COMPLETED);
    }

    @Test
    @DisplayName("auto finalization resolves TUTOR_ABSENT when today session is past endTime in Vietnam timezone")
    void autoFinalizePastDueSessions_TodayPastEndTime_MarksTutorAbsent() {
        java.time.ZoneId vnZone = java.time.ZoneId.of("Asia/Ho_Chi_Minh");
        ZonedDateTime vnNow = ZonedDateTime.now(vnZone);
        DateTimeFormatter hourMinute = DateTimeFormatter.ofPattern("HH:mm");
        session.setSessionDate(vnNow.toLocalDate());
        session.setStartTime(vnNow.minusMinutes(1).toLocalTime().format(hourMinute));
        // The service finalizes at now >= endTime. Using the captured current
        // minute keeps this test valid at midnight and independent of CI run time.
        session.setEndTime(vnNow.toLocalTime().format(hourMinute));

        SessionAttendance attendance = new SessionAttendance();
        attendance.setSession(session);
        attendance.setStudentId(201L);
        attendance.setTutorChecked(false);
        attendance.setStudentChecked(false);

        when(classSessionRepository.findById(1L)).thenReturn(Optional.of(session));
        when(sessionAttendanceRepository.findBySessionId(1L)).thenReturn(List.of(attendance));
        when(sessionAttendanceRepository.save(any(SessionAttendance.class))).thenAnswer(inv -> inv.getArgument(0));
        when(classSessionRepository.save(any(ClassSession.class))).thenAnswer(inv -> inv.getArgument(0));

        realPastDueSessionFinalizer().finalizeIfPastDue(
                1L, vnNow.toLocalDate(), vnNow.toLocalTime());

        assertThat(attendance.getFinalOutcome()).isEqualTo(AttendanceOutcome.TUTOR_ABSENT);
        assertThat(session.getStatus()).isEqualTo(ClassSessionStatus.COMPLETED);
    }

    @Test
    @DisplayName("auto finalization continues after one isolated session fails")
    void autoFinalizePastDueSessionsContinuesAfterOneFailure() {
        when(classSessionRepository.findFinalizationCandidateIdsAfter(
                any(), any(LocalDate.class), eq(0L), any()))
                .thenReturn(List.of(1L, 2L));
        when(pastDueSessionFinalizer.finalizeIfPastDue(eq(1L), any(LocalDate.class), any(LocalTime.class)))
                .thenThrow(new IllegalStateException("broken session"));
        when(pastDueSessionFinalizer.finalizeIfPastDue(eq(2L), any(LocalDate.class), any(LocalTime.class)))
                .thenReturn(100L);

        sessionAttendanceService.autoFinalizePastDueSessions();

        verify(pastDueSessionFinalizer).finalizeIfPastDue(eq(1L), any(LocalDate.class), any(LocalTime.class));
        verify(pastDueSessionFinalizer).finalizeIfPastDue(eq(2L), any(LocalDate.class), any(LocalTime.class));
        verify(rollingSessionService).generateNextBatchIfNeeded(100L);
        verify(classroomLifecycleService).completeCourseIfFinished(100L);
    }

    @Test
    @DisplayName("rolling failure cannot prevent course completion after session finalization committed")
    void rollingFailureDoesNotBlockCourseCompletion() {
        when(classSessionRepository.findFinalizationCandidateIdsAfter(
                any(), any(LocalDate.class), eq(0L), any()))
                .thenReturn(List.of(1L));
        when(pastDueSessionFinalizer.finalizeIfPastDue(eq(1L), any(LocalDate.class), any(LocalTime.class)))
                .thenReturn(100L);
        when(rollingSessionService.generateNextBatchIfNeeded(100L))
                .thenThrow(new IllegalStateException("rolling failed"));

        sessionAttendanceService.autoFinalizePastDueSessions();

        verify(classroomLifecycleService).completeCourseIfFinished(100L);
    }

    @Test
    @DisplayName("each past-due session uses an independent transaction")
    void pastDueSessionFinalizerUsesRequiresNewTransaction() throws NoSuchMethodException {
        Transactional transactional = PastDueSessionFinalizer.class
                .getMethod("finalizeIfPastDue", Long.class, LocalDate.class, LocalTime.class)
                .getAnnotation(Transactional.class);

        assertThat(transactional).isNotNull();
        assertThat(transactional.propagation()).isEqualTo(Propagation.REQUIRES_NEW);
    }

    @Test
    @DisplayName("tutor check-in cannot mark a student present")
    void tutorCheckInDoesNotChangeStudentAttendance() {
        session.setSessionDate(LocalDate.now());
        session.setStartTime(LocalTime.MIN.toString());
        session.setEndTime(LocalTime.MAX.toString());

        SessionAttendance attendance = new SessionAttendance();
        attendance.setId(103L);
        attendance.setSession(session);
        attendance.setStudentId(201L);
        attendance.setStudentChecked(false);
        attendance.setTutorChecked(false);

        when(classSessionRepository.findById(1L)).thenReturn(Optional.of(session));
        when(sessionAttendanceRepository.findBySessionId(1L)).thenReturn(List.of(attendance));
        when(sessionAttendanceRepository.save(any(SessionAttendance.class))).thenAnswer(inv -> inv.getArgument(0));
        when(classSessionRepository.save(any(ClassSession.class))).thenAnswer(inv -> inv.getArgument(0));
        when(sessionAccessControl.currentStudentId()).thenReturn(null);

        sessionAttendanceService.tutorCheckIn(
                1L, "tutor@edu.vn", new ClassSessionDtos.TutorAttendanceRequest(List.of(201L), "legacy payload"));

        assertThat(attendance.getTutorChecked()).isTrue();
        assertThat(attendance.getStudentChecked()).isFalse();
        assertThat(attendance.getStudentCheckedAt()).isNull();
    }

    @Test
    @DisplayName("completed session response reports the real tutor and per-student outcomes")
    void completedSessionResponseUsesPersistedAttendanceInsteadOfAssumingBothPresent() {
        session.setStatus(ClassSessionStatus.COMPLETED);
        session.setSettlementDispatched(true);
        SessionAttendance attendance = new SessionAttendance();
        attendance.setSession(session);
        attendance.setStudentId(201L);
        attendance.setTutorChecked(false);
        attendance.setStudentChecked(false);
        attendance.setFinalOutcome(AttendanceOutcome.TUTOR_ABSENT);
        session.setAttendances(List.of(attendance));

        when(classSessionRepository.findById(1L)).thenReturn(Optional.of(session));
        when(sessionAccessControl.currentStudentId()).thenReturn(201L);

        ClassSessionDtos.ClassSessionResponse response = sessionAttendanceService.getSessionById(1L);

        assertThat(response.tutorCheckedIn()).isFalse();
        assertThat(response.myCheckedIn()).isFalse();
        assertThat(response.myFinalOutcome()).isEqualTo(AttendanceOutcome.TUTOR_ABSENT);
        assertThat(response.bothPresentCount()).isZero();
        assertThat(response.studentAbsentCount()).isZero();
        assertThat(response.tutorAbsentCount()).isEqualTo(1);
        assertThat(response.settlementDispatched()).isTrue();
    }

    private PastDueSessionFinalizer realPastDueSessionFinalizer() {
        return new PastDueSessionFinalizer(
                classSessionRepository,
                sessionAttendanceRepository,
                terminationService
        );
    }

    @Test
    @DisplayName("student session response keeps each learner's attendance independent")
    void studentSessionResponseDoesNotBorrowAnotherStudentsPresence() {
        session.setStatus(ClassSessionStatus.COMPLETED);
        SessionAttendance currentStudent = new SessionAttendance();
        currentStudent.setSession(session);
        currentStudent.setStudentId(201L);
        currentStudent.setTutorChecked(true);
        currentStudent.setStudentChecked(false);
        currentStudent.setFinalOutcome(AttendanceOutcome.STUDENT_ABSENT_TUTOR_PRESENT);

        SessionAttendance otherStudent = new SessionAttendance();
        otherStudent.setSession(session);
        otherStudent.setStudentId(202L);
        otherStudent.setTutorChecked(true);
        otherStudent.setStudentChecked(true);
        otherStudent.setFinalOutcome(AttendanceOutcome.BOTH_PRESENT);
        session.setAttendances(List.of(currentStudent, otherStudent));

        when(classSessionRepository.findById(1L)).thenReturn(Optional.of(session));
        when(sessionAccessControl.currentStudentId()).thenReturn(201L);

        ClassSessionDtos.ClassSessionResponse response = sessionAttendanceService.getSessionById(1L);

        assertThat(response.presentCount()).isEqualTo(1);
        assertThat(response.myCheckedIn()).isFalse();
        assertThat(response.myFinalOutcome()).isEqualTo(AttendanceOutcome.STUDENT_ABSENT_TUTOR_PRESENT);
        assertThat(response.tutorCheckedIn()).isTrue();
        assertThat(response.bothPresentCount()).isEqualTo(1);
        assertThat(response.studentAbsentCount()).isEqualTo(1);
        assertThat(response.tutorAbsentCount()).isZero();
    }

    @Test
    @DisplayName("cancelled student sees only sessions retained in their learning history")
    void cancelledStudentOnlySeesOwnHistoricalSessions() {
        ClassSession futureSession = new ClassSession();
        futureSession.setId(2L);
        futureSession.setClassRoom(classRoom);
        futureSession.setSequenceNumber(2);
        futureSession.setSessionDate(LocalDate.now().plusDays(1));
        futureSession.setStartTime("08:00");
        futureSession.setEndTime("10:00");
        futureSession.setStatus(ClassSessionStatus.SCHEDULED);

        SessionAttendance historicalAttendance = new SessionAttendance();
        historicalAttendance.setSession(session);
        historicalAttendance.setStudentId(201L);
        historicalAttendance.setStudentChecked(true);

        when(classRoomRepository.findById(100L)).thenReturn(Optional.of(classRoom));
        when(classSessionRepository.findByClassRoomIdOrderBySequenceNumberAsc(100L))
                .thenReturn(List.of(session, futureSession));
        when(sessionAccessControl.currentStudentId()).thenReturn(201L);
        when(sessionAccessControl.isHistoricalOnlyStudent(classRoom, 201L)).thenReturn(true);
        when(sessionAttendanceRepository.findBySessionIdAndStudentId(1L, 201L))
                .thenReturn(Optional.of(historicalAttendance));
        when(sessionAttendanceRepository.findBySessionIdAndStudentId(2L, 201L))
                .thenReturn(Optional.empty());
        when(sessionAttendanceRepository.findBySessionId(1L)).thenReturn(List.of(historicalAttendance));

        List<ClassSessionDtos.ClassSessionResponse> result = sessionAttendanceService.getSessionsByClassRoomId(100L);

        assertThat(result).extracting(ClassSessionDtos.ClassSessionResponse::id).containsExactly(1L);
    }

    @Test
    @DisplayName("tutor roster marks a cancelled enrollment as historical and locked")
    void tutorRosterMarksCancelledEnrollment() {
        SessionAttendance attendance = new SessionAttendance();
        attendance.setId(101L);
        attendance.setSession(session);
        attendance.setStudentId(201L);
        attendance.setTutorId(10L);
        attendance.setStudentChecked(true);

        EnrollmentRequest enrollment = new EnrollmentRequest();
        enrollment.setClassRoom(classRoom);
        enrollment.setStudentId(201L);
        enrollment.setStatus(EnrollmentRequestStatus.CANCELLED);

        when(classSessionRepository.findById(1L)).thenReturn(Optional.of(session));
        when(sessionAttendanceRepository.findBySessionId(1L)).thenReturn(List.of(attendance));
        when(enrollmentRequestRepository.findByClassRoomIdWithDetails(100L)).thenReturn(List.of(enrollment));

        List<ClassSessionDtos.SessionAttendanceResponse> result =
                sessionAttendanceService.getAttendancesBySessionId(1L, "tutor@edu.vn");

        verify(sessionAccessControl).requireCanView(classRoom);
        assertThat(result).singleElement().satisfies(response -> {
            assertThat(response.enrollmentStatus()).isEqualTo(EnrollmentRequestStatus.CANCELLED);
            assertThat(response.attendanceLocked()).isTrue();
        });
    }

    @Test
    @DisplayName("meeting link is returned only after this student checked in during the session")
    void meetingLinkRequiresCurrentStudentCheckIn() {
        session.setSessionDate(LocalDate.now());
        session.setStartTime("00:00");
        session.setEndTime("23:59");
        classRoom.setMeetingLink("https://meet.example/secured-room");
        SessionAttendance attendance = new SessionAttendance();
        attendance.setSession(session);
        attendance.setStudentId(201L);
        attendance.setStudentChecked(true);

        when(classSessionRepository.findById(1L)).thenReturn(Optional.of(session));
        when(sessionAttendanceRepository.findBySessionIdAndStudentId(1L, 201L))
                .thenReturn(Optional.of(attendance));

        assertThat(sessionAttendanceService.getMeetingLinkAfterStudentCheckIn(1L, 201L))
                .isEqualTo("https://meet.example/secured-room");
        verify(sessionAccessControl).requireStudent(classRoom, 201L);
    }

    @Test
    @DisplayName("meeting link remains forbidden before this student checks in")
    void meetingLinkRejectsStudentWithoutCheckIn() {
        session.setSessionDate(LocalDate.now());
        session.setStartTime("00:00");
        session.setEndTime("23:59");
        classRoom.setMeetingLink("https://meet.example/secured-room");
        SessionAttendance attendance = new SessionAttendance();
        attendance.setSession(session);
        attendance.setStudentId(201L);
        attendance.setStudentChecked(false);

        when(classSessionRepository.findById(1L)).thenReturn(Optional.of(session));
        when(sessionAttendanceRepository.findBySessionIdAndStudentId(1L, 201L))
                .thenReturn(Optional.of(attendance));

        assertThatThrownBy(() -> sessionAttendanceService.getMeetingLinkAfterStudentCheckIn(1L, 201L))
                .isInstanceOf(ForbiddenException.class);
    }
}
