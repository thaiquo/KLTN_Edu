package iuh.fit.learning_service.service;

import iuh.fit.learning_service.entity.*;
import iuh.fit.learning_service.enums.ClassSessionStatus;
import iuh.fit.learning_service.repository.*;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class RollingSessionServiceTest {
    private final ClassRoomRepository rooms = mock(ClassRoomRepository.class);
    private final ClassSessionRepository sessions = mock(ClassSessionRepository.class);
    private final EnrollmentRequestRepository enrollments = mock(EnrollmentRequestRepository.class);
    private final SessionAttendanceRepository attendances = mock(SessionAttendanceRepository.class);
    private final RollingSessionService service = new RollingSessionService(
            rooms, sessions, enrollments, attendances, new CanonicalSessionPlanner());

    private ClassRoom room() {
        ClassRoom room = new ClassRoom();
        room.setId(1L);
        room.setTotalSessions(6);
        room.setSessionsPerWeek(3);
        room.setStartDate(LocalDate.of(2026, 9, 7));
        when(rooms.findByIdForUpdate(1L)).thenReturn(Optional.of(room));
        return room;
    }

    private ClassSession session(int sequence, ClassSessionStatus status) {
        ClassSession session = new ClassSession();
        session.setSequenceNumber(sequence);
        session.setStatus(status);
        session.setSessionDate(LocalDate.of(2026, 9, 7).plusDays(sequence - 1));
        return session;
    }

    @Test
    void finishingFirstSessionDoesNotGenerateNextWeek() {
        room();
        when(sessions.findByClassRoomIdOrderBySequenceNumberAsc(1L)).thenReturn(List.of(
                session(1, ClassSessionStatus.COMPLETED), session(2, ClassSessionStatus.SCHEDULED),
                session(3, ClassSessionStatus.SCHEDULED)));
        assertThat(service.generateNextBatchIfNeeded(1L)).isEmpty();
        verify(sessions, never()).save(any());
        verifyNoInteractions(enrollments, attendances);
    }

    @Test
    void emptyScheduleAfterCompletedWeekDoesNotLoopOrCreateSessions() {
        room().setSchedules(List.of());
        when(sessions.findByClassRoomIdOrderBySequenceNumberAsc(1L)).thenReturn(List.of(
                session(1, ClassSessionStatus.COMPLETED), session(2, ClassSessionStatus.COMPLETED),
                session(3, ClassSessionStatus.COMPLETED)));
        assertThat(service.generateNextBatchIfNeeded(1L)).isEmpty();
        verify(sessions, never()).save(any());
    }

    @Test
    void completedCourseDoesNotGenerateMoreSessions() {
        room().setTotalSessions(1);
        when(sessions.findByClassRoomIdOrderBySequenceNumberAsc(1L)).thenReturn(List.of(session(1, ClassSessionStatus.COMPLETED)));
        assertThat(service.generateNextBatchIfNeeded(1L)).isEmpty();
        verify(sessions, never()).save(any());
    }

    @Test
    void activationCreatesMissingAttendancesOnlyForOpenSessions() {
        ClassRoom room = room();
        room.setTutorProfileId(77L);
        EnrollmentRequest enrollment = new EnrollmentRequest();
        enrollment.setClassRoom(room);
        enrollment.setStudentId(100L);
        enrollment.setStudentEmail("student@example.com");
        enrollment.setStudentName("Student Demo");

        ClassSession scheduled = session(1, ClassSessionStatus.SCHEDULED);
        ReflectionTestUtils.setField(scheduled, "id", 10L);
        ClassSession completed = session(2, ClassSessionStatus.COMPLETED);
        ReflectionTestUtils.setField(completed, "id", 11L);
        ClassSession existing = session(3, ClassSessionStatus.SCHEDULED);
        ReflectionTestUtils.setField(existing, "id", 12L);

        when(sessions.findByClassRoomIdOrderBySequenceNumberAsc(1L))
                .thenReturn(List.of(scheduled, completed, existing));
        when(attendances.findBySessionIdAndStudentId(10L, 100L)).thenReturn(Optional.empty());
        when(attendances.findBySessionIdAndStudentId(12L, 100L))
                .thenReturn(Optional.of(new SessionAttendance()));

        int created = service.createMissingAttendancesForEnrollment(enrollment);

        assertThat(created).isEqualTo(1);
        verify(attendances).save(argThat(attendance ->
                attendance.getSession() == scheduled
                        && attendance.getStudentId().equals(100L)
                        && attendance.getTutorId().equals(77L)
                        && !attendance.getStudentChecked()
                        && !attendance.getTutorChecked()));
    }

    @Test
    void terminalClassroomNeverGeneratesInitialOrNextBatchSessions() {
        ClassRoom r = room();
        r.setStatus(iuh.fit.learning_service.enums.ClassRoomStatus.CANCELLED);
        assertThat(service.generateInitialWeekSessions(1L)).isEmpty();
        assertThat(service.generateNextBatchIfNeeded(1L)).isEmpty();

        r.setStatus(iuh.fit.learning_service.enums.ClassRoomStatus.CLOSED);
        assertThat(service.generateInitialWeekSessions(1L)).isEmpty();
        assertThat(service.generateNextBatchIfNeeded(1L)).isEmpty();

        r.setStatus(iuh.fit.learning_service.enums.ClassRoomStatus.COMPLETED);
        assertThat(service.generateInitialWeekSessions(1L)).isEmpty();
        assertThat(service.generateNextBatchIfNeeded(1L)).isEmpty();

        r.setStatus(iuh.fit.learning_service.enums.ClassRoomStatus.ACTIVE);
        r.setTerminationCutoffSession(3);
        assertThat(service.generateInitialWeekSessions(1L)).isEmpty();
        assertThat(service.generateNextBatchIfNeeded(1L)).isEmpty();

        verify(sessions, never()).save(any());
    }

    @Test
    void initialBatchKeepsMultipleNonOverlappingSlotsOnSameDay() {
        ClassRoom room = room();
        room.setTotalSessions(4);
        room.setSessionsPerWeek(2);
        room.setSchedules(List.of(
                schedule(room, 2, "18:00", "19:00"),
                schedule(room, 2, "08:00", "09:00")));
        when(sessions.countByClassRoomId(1L)).thenReturn(0L);
        when(sessions.save(any(ClassSession.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(enrollments.findByClassRoomIdAndStatus(anyLong(), any())).thenReturn(List.of());

        List<ClassSession> generated = service.generateInitialWeekSessions(1L);

        assertThat(generated).extracting(
                        ClassSession::getSequenceNumber,
                        ClassSession::getSessionDate,
                        ClassSession::getStartTime)
                .containsExactly(
                        org.assertj.core.groups.Tuple.tuple(1, LocalDate.of(2026, 9, 7), "08:00"),
                        org.assertj.core.groups.Tuple.tuple(2, LocalDate.of(2026, 9, 7), "18:00"));
    }

    @Test
    void legacyClassRoomWithDivergentPrefixFallsBackGracefully() {
        ClassRoom room = room();
        room.setTrialPolicyVersion(null); // legacy non-trial
        room.setTotalSessions(4);
        room.setSessionsPerWeek(2);
        room.setSchedules(List.of(schedule(room, 2, "08:00", "09:00")));

        // Persisted session has date that differs from canonical schedule (e.g. rescheduled)
        ClassSession legacySession = session(1, ClassSessionStatus.COMPLETED);
        legacySession.setSessionDate(LocalDate.of(2026, 9, 8)); // Tue instead of Mon
        legacySession.setStartTime("10:00");
        legacySession.setEndTime("11:00");

        when(sessions.findByClassRoomIdOrderBySequenceNumberAsc(1L)).thenReturn(List.of(legacySession));
        when(sessions.save(any(ClassSession.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(enrollments.findByClassRoomIdAndStatus(anyLong(), any())).thenReturn(List.of());

        List<ClassSession> nextBatch = service.generateNextBatchIfNeeded(1L);

        // Does NOT throw; falls back to legacy generation from last session date!
        assertThat(nextBatch).isNotEmpty();
        assertThat(nextBatch.get(0).getSequenceNumber()).isEqualTo(2);
    }

    @Test
    void trialClassRoomWithDivergentPrefixThrowsException() {
        ClassRoom room = room();
        room.setTrialPolicyVersion((short) 1); // trial-enabled
        room.setTotalSessions(4);
        room.setSessionsPerWeek(2);
        room.setSchedules(List.of(schedule(room, 2, "08:00", "09:00")));

        ClassSession divergentSession = session(1, ClassSessionStatus.COMPLETED);
        divergentSession.setSessionDate(LocalDate.of(2026, 9, 8)); // Diverges from canonical Monday
        divergentSession.setStartTime("10:00");
        divergentSession.setEndTime("11:00");

        when(sessions.findByClassRoomIdOrderBySequenceNumberAsc(1L)).thenReturn(List.of(divergentSession));

        org.assertj.core.api.Assertions.assertThatThrownBy(() -> service.generateNextBatchIfNeeded(1L))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("diverges from the canonical classroom schedule");
    }

    private ClassSchedule schedule(ClassRoom room, int dayOfWeek, String startTime, String endTime) {
        ClassSchedule schedule = new ClassSchedule();
        schedule.setClassRoom(room);
        schedule.setDayOfWeek(dayOfWeek);
        schedule.setStartTime(startTime);
        schedule.setEndTime(endTime);
        return schedule;
    }
}
