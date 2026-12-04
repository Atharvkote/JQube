package net.jqube.scanner.services;

import jakarta.annotation.PreDestroy;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.Map;
import java.util.UUID;
import java.util.concurrent.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class ScannerHeartbeatService {

    private final ServerIngestionClient serverIngestionClient;

    private final ScheduledExecutorService scheduler = Executors.newScheduledThreadPool(2, r -> {
        Thread t = new Thread(r, "scanner-heartbeat");
        t.setDaemon(true);
        return t;
    });

    private final Map<UUID, ScheduledFuture<?>> activeHeartbeats = new ConcurrentHashMap<>();

    public void startHeartbeat(UUID scanId, String workerId, int intervalSeconds, int extensionSeconds) {
        if (scanId == null || workerId == null) return;

        stopHeartbeat(scanId);

        ScheduledFuture<?> future = scheduler.scheduleAtFixedRate(() -> {
            try {
                boolean renewed = serverIngestionClient.sendHeartbeat(scanId, workerId, extensionSeconds);
                if (!renewed) {
                    log.warn("Heartbeat renewal failed for scanId={}, workerId={}. Lease may have been lost.",
                            scanId, workerId);
                } else {
                    log.debug("Heartbeat renewed successfully for scanId={}", scanId);
                }
            } catch (Exception e) {
                log.warn("Exception sending heartbeat for scanId={}: {}", scanId, e.getMessage());
            }
        }, intervalSeconds, intervalSeconds, TimeUnit.SECONDS);

        activeHeartbeats.put(scanId, future);
        log.info("Started background heartbeat for scanId={}, interval={}s, extension={}s",
                scanId, intervalSeconds, extensionSeconds);
    }

    public void stopHeartbeat(UUID scanId) {
        if (scanId == null) return;
        ScheduledFuture<?> future = activeHeartbeats.remove(scanId);
        if (future != null) {
            future.cancel(false);
            log.info("Stopped background heartbeat for scanId={}", scanId);
        }
    }

    @PreDestroy
    public void onShutdown() {
        for (UUID scanId : activeHeartbeats.keySet()) {
            stopHeartbeat(scanId);
        }
        scheduler.shutdown();
        try {
            if (!scheduler.awaitTermination(2, TimeUnit.SECONDS)) {
                scheduler.shutdownNow();
            }
        } catch (InterruptedException e) {
            scheduler.shutdownNow();
            Thread.currentThread().interrupt();
        }
    }
}
