package net.jqube.server.services.scan;

public interface ScanRecoveryService {

    int recoverAbandonedScans();

    int recoverExpiredOutboxClaims();
}
