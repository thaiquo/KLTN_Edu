package iuh.fit.ai_service.service.semantic;

import iuh.fit.ai_service.service.semantic.ClassSemanticIndexDtos.ClassSyncResult;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "class.semantic.index.auto-recovery-enabled", havingValue = "true", matchIfMissing = true)
public class ClassSemanticIndexRecoveryScheduler {
    private static final Logger log = LoggerFactory.getLogger(ClassSemanticIndexRecoveryScheduler.class);
    private final ClassSemanticIndexService indexService;

    public ClassSemanticIndexRecoveryScheduler(ClassSemanticIndexService indexService) {
        this.indexService = indexService;
    }

    @Scheduled(initialDelayString = "${class.semantic.index.startup-delay-ms:10000}",
            fixedDelayString = "${class.semantic.index.recovery-interval-ms:60000}")
    public void synchronize() {
        try {
            ClassSyncResult result = indexService.sync(null);
            log.info("Class semantic index sync completed: indexed={}, skipped={}, failed={}, staleRemoved={}",
                    result.indexed(), result.skipped(), result.failed(), result.staleRemoved());
        } catch (RuntimeException exception) {
            log.warn("Class semantic index sync deferred: {}", exception.getClass().getSimpleName());
        }
    }
}
