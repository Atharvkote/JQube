package net.jqube.server.services.maintenance;

public interface DataRetentionService {

    long purgeExpiredScanLogs(int retentionDays);

    long purgeExpiredWebhookDeliveries(int retentionDays);

    void executeScheduledRetentionCleanup();
}
