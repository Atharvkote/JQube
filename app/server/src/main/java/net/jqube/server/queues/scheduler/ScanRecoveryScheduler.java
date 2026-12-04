package net.jqube.server.queues.scheduler;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.services.scan.ScanRecoveryService;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class ScanRecoveryScheduler {

    private final ScanRecoveryService scanRecoveryService;

    @Scheduled(fixedDelay = 30000)
    public void runRecovery() {
        try {
            int outboxRecovered = scanRecoveryService.recoverExpiredOutboxClaims();
            int scansRecovered = scanRecoveryService.recoverAbandonedScans();
            if (outboxRecovered > 0 || scansRecovered > 0) {
                log.info("Recovery run completed: outboxClaimsRecovered={}, abandonedScansRecovered={}",
                        outboxRecovered, scansRecovered);
            }
        } catch (Exception e) {
            log.error("Error during scheduled scan recovery", e);
        }
    }
}
