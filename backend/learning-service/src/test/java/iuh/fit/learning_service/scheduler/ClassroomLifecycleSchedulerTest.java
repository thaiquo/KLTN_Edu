package iuh.fit.learning_service.scheduler;

import iuh.fit.learning_service.enums.ClassRoomStatus;
import iuh.fit.learning_service.enums.ClassSessionStatus;
import iuh.fit.learning_service.repository.ClassRoomRepository;
import iuh.fit.learning_service.service.ClassroomLifecycleService;
import iuh.fit.learning_service.service.SessionAttendanceService;
import iuh.fit.learning_service.service.RollingSessionService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ClassroomLifecycleSchedulerTest {

    @Mock
    private ClassRoomRepository classRoomRepository;

    @Mock
    private ClassroomLifecycleService classroomLifecycleService;

    @Mock
    private SessionAttendanceService sessionAttendanceService;

    @Mock
    private RollingSessionService rollingSessionService;

    private ClassroomLifecycleScheduler scheduler;

    @BeforeEach
    void setUp() {
        scheduler = new ClassroomLifecycleScheduler(
                classRoomRepository,
                classroomLifecycleService,
                sessionAttendanceService,
                rollingSessionService
        );
    }

    @Test
    void scanAndLockProcessesEachCandidateSeparatelyAndContinuesOnError() {
        when(classRoomRepository.findStartingClassroomCandidateIds(eq(ClassRoomStatus.PUBLISHED), eq(ClassRoomStatus.ACTIVE), any(LocalDate.class)))
                .thenReturn(List.of(101L, 102L, 103L));

        doThrow(new RuntimeException("Simulated lock timeout on classroom 101"))
                .when(classroomLifecycleService).processStartingClassroom(eq(101L), any(LocalDate.class));

        scheduler.scanAndLockStartingClassrooms();

        // 101 failed, but 102 and 103 must still be processed
        verify(classroomLifecycleService).processStartingClassroom(eq(101L), any(LocalDate.class));
        verify(classroomLifecycleService).processStartingClassroom(eq(102L), any(LocalDate.class));
        verify(classroomLifecycleService).processStartingClassroom(eq(103L), any(LocalDate.class));
    }

    @Test
    void completionScanProcessesEachCandidateSeparatelyAndContinuesOnError() {
        when(classRoomRepository.findCourseCompletionCandidateIds(any()))
                .thenReturn(List.of(201L, 202L, 203L));
        doAnswer(invocation -> {
            Long classroomId = invocation.getArgument(0);
            if (classroomId == 202L) {
                throw new RuntimeException("Simulated lock timeout on classroom 202");
            }
            return false;
        }).when(classroomLifecycleService).completeCourseIfFinished(anyLong());

        scheduler.scanAndCompleteFinishedClassrooms();

        verify(classroomLifecycleService).completeCourseIfFinished(201L);
        verify(classroomLifecycleService).completeCourseIfFinished(202L);
        verify(classroomLifecycleService).completeCourseIfFinished(203L);
    }

    @Test
    void rollingRecoveryRunsOnlyForEligibleCandidateIdsAndContinuesOnError() {
        when(classRoomRepository.findRollingRecoveryCandidateIds(any(), eq(ClassSessionStatus.COMPLETED)))
                .thenReturn(List.of(201L, 202L));
        when(rollingSessionService.generateNextBatchIfNeeded(201L))
                .thenThrow(new IllegalStateException("temporary failure"));

        scheduler.scanAndCompleteFinishedClassrooms();

        verify(rollingSessionService).generateNextBatchIfNeeded(201L);
        verify(rollingSessionService).generateNextBatchIfNeeded(202L);
    }
}
