package iuh.fit.ai_service.service.semantic;

import iuh.fit.ai_service.service.semantic.TutorSemanticIndexDtos.SyncResult;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class TutorSemanticIndexRecoverySchedulerTest {

    @Test
    void readyIndexIsIncrementallySynchronized() {
        TutorSemanticIndexService service = mock(TutorSemanticIndexService.class);
        when(service.sync(null)).thenReturn(new SyncResult(30, 107, 0, 107, 0, 0, List.of()));

        new TutorSemanticIndexRecoveryScheduler(service).recoverIfNeeded();

        verify(service).sync(null);
    }

    @Test
    void emptyIndexTriggersIdempotentFullSync() {
        TutorSemanticIndexService service = mock(TutorSemanticIndexService.class);
        when(service.sync(null)).thenReturn(new SyncResult(30, 107, 107, 0, 0, 0, List.of()));

        new TutorSemanticIndexRecoveryScheduler(service).recoverIfNeeded();

        verify(service).sync(null);
    }

    @Test
    void persistedReadyIndexGetsOneIdempotentSyncAfterProcessRestart() {
        TutorSemanticIndexService service = mock(TutorSemanticIndexService.class);
        when(service.sync(null)).thenReturn(new SyncResult(30, 107, 0, 107, 0, 0, List.of()));

        new TutorSemanticIndexRecoveryScheduler(service).recoverIfNeeded();

        verify(service).sync(null);
    }

    @Test
    void unavailableQdrantDoesNotCrashSchedulerThread() {
        TutorSemanticIndexService service = mock(TutorSemanticIndexService.class);
        when(service.sync(null)).thenThrow(new SemanticVectorStoreException("Qdrant unavailable"));

        new TutorSemanticIndexRecoveryScheduler(service).recoverIfNeeded();

        verify(service).sync(null);
    }
}
