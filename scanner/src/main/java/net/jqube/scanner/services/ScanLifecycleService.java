package net.jqube.scanner.services;

import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Slf4j
@Service
public class ScanLifecycleService {

    private final Set<UUID> activeJobIds = ConcurrentHashMap.newKeySet();

    public boolean tryRegisterJob(UUID jobId) {
        if (jobId == null) {
            return false;
        }
        return activeJobIds.add(jobId);
    }

    public void unregisterJob(UUID jobId) {
        if (jobId != null) {
            activeJobIds.remove(jobId);
        }
    }

    public boolean isJobRunning(UUID jobId) {
        return jobId != null && activeJobIds.contains(jobId);
    }

    @PreDestroy
    public void onShutdown() {
        if (!activeJobIds.isEmpty()) {
            log.warn("Application shutting down while {} scan jobs are active: {}",
                    activeJobIds.size(), activeJobIds);
        }
    }
}
