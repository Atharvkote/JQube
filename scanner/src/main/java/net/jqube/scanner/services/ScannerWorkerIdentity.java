package net.jqube.scanner.services;

import lombok.Getter;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Getter
@Component
public class ScannerWorkerIdentity {

    private final String workerId;

    public ScannerWorkerIdentity() {
        this.workerId = "scanner-worker-" + UUID.randomUUID().toString().substring(0, 8);
    }

    public ScannerWorkerIdentity(String customWorkerId) {
        this.workerId = customWorkerId != null ? customWorkerId : "scanner-worker-" + UUID.randomUUID().toString().substring(0, 8);
    }
}
