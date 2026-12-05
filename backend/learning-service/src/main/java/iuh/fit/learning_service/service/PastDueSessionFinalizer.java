package iuh.fit.learning_service.service;

import iuh.fit.learning_service.entity.ClassSession;
import iuh.fit.learning_service.entity.SessionAttendance;
import iuh.fit.learning_service.enums.AttendanceOutcome;
import iuh.fit.learning_service.enums.ClassSessionStatus;
import iuh.fit.learning_service.repository.ClassSessionRepository;
import iuh.fit.learning_service.repository.SessionAttendanceRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;

/** Finalizes exactly one session in an isolated transaction. */
@Slf4j
@Service
@RequiredArgsConstructor
public class PastDueSessionFinalizer {

    private final ClassSessionRepository classSessionRepository;
    private final SessionAttendanceRepository sessionAttendanceRepository;
    private final RollingSessionService rollingSessionService;
    private final ClassroomLifecycleService classroomLifecycleService;
    private final LearningTerminationService terminationService;

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public boolean finalizeIfPastDue(Long sessionId, LocalDate today, LocalTime now) {
        ClassSession session = classSessionRepository.findById(sessionId).orElse(null);
        if (session == null
                || (session.getStatus() != ClassSessionStatus.SCHEDULED
                && session.getStatus() != ClassSessionStatus.IN_PROGRESS)
                || !isPastDue(session, today, now)
                || terminationService.isWholeClassSessionStopped(session)) {
            return false;
        }

        List<SessionAttendance> attendances = sessionAttendanceRepository.findBySessionId(session.getId());
        for (SessionAttendance attendance : attendances) {
            boolean tutorChecked = Boolean.TRUE.equals(attendance.getTutorChecked());
            boolean studentChecked = Boolean.TRUE.equals(attendance.getStudentChecked());

            if (tutorChecked && studentChecked) {
                attendance.setFinalOutcome(AttendanceOutcome.BOTH_PRESENT);
            } else if (tutorChecked) {
                attendance.setFinalOutcome(AttendanceOutcome.STUDENT_ABSENT_TUTOR_PRESENT);
            } else {
                attendance.setFinalOutcome(AttendanceOutcome.TUTOR_ABSENT);
            }
            sessionAttendanceRepository.save(attendance);
        }

        session.setStatus(ClassSessionStatus.COMPLETED);
        if (session.getAttendanceFinalizedAt() == null) {
            session.setAttendanceFinalizedAt(OffsetDateTime.now(ZoneOffset.UTC));
        }
        classSessionRepository.save(session);

        Long classroomId = session.getClassRoom().getId();
        rollingSessionService.generateNextBatchIfNeeded(classroomId);
        classroomLifecycleService.completeCourseIfFinished(classroomId);

        log.info("Auto-finalized Session #{} for ClassRoom #{} after reaching endTime {}. Outcomes resolved.",
                session.getId(), classroomId, session.getEndTime());
        return true;
    }

    private boolean isPastDue(ClassSession session, LocalDate today, LocalTime now) {
        if (session.getSessionDate() == null || session.getEndTime() == null) {
            return false;
        }
        if (session.getSessionDate().isBefore(today)) {
            return true;
        }
        if (!session.getSessionDate().isEqual(today)) {
            return false;
        }
        try {
            return !now.isBefore(LocalTime.parse(session.getEndTime()));
        } catch (RuntimeException invalidEndTime) {
            log.warn("Session #{} has invalid endTime '{}'; skipping automatic finalization",
                    session.getId(), session.getEndTime());
            return false;
        }
    }
}
