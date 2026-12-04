package net.jqube.server.services.maintenance.impls;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.services.maintenance.DataRetentionService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;

@Slf4j
@Service
@RequiredArgsConstructor
public class DataRetentionServiceImpl implements DataRetentionService {

    private final JdbcTemplate jdbcTemplate;

    @Override
    @Transactional
    public long purgeExpiredScanLogs(int retentionDays) {
        Instant cutoff = Instant.now().minus(retentionDays, ChronoUnit.DAYS);
        log.info("Executing scan logs retention cleanup: deleting logs older than {} days (cutoff: {})", retentionDays, cutoff);

        int deleted = jdbcTemplate.update(
                "DELETE FROM scan_logs WHERE timestamp < ?",
                java.sql.Timestamp.from(cutoff)
        );

        log.info("Scan logs retention cleanup completed: purged {} records.", deleted);
        return deleted;
    }

    @Override
    @Transactional
    public long purgeExpiredWebhookDeliveries(int retentionDays) {
        Instant cutoff = Instant.now().minus(retentionDays, ChronoUnit.DAYS);
        log.info("Executing webhook deliveries retention cleanup: deleting deliveries older than {} days (cutoff: {})", retentionDays, cutoff);

        int deleted = jdbcTemplate.update(
                "DELETE FROM github_webhook_deliveries WHERE created_at < ?",
                java.sql.Timestamp.from(cutoff)
        );

        log.info("Webhook deliveries retention cleanup completed: purged {} records.", deleted);
        return deleted;
    }

    @Override
    @Scheduled(cron = "0 0 2 * * *") // Daily at 02:00 AM UTC
    @Transactional
    public void executeScheduledRetentionCleanup() {
        log.info("Starting scheduled daily data retention & lifecycle cleanup task...");
        try {
            purgeExpiredScanLogs(90);
            purgeExpiredWebhookDeliveries(60);

            // Update retention policy audit table
            jdbcTemplate.update(
                    "UPDATE data_retention_policies SET last_purged_at = CURRENT_TIMESTAMP WHERE is_active = TRUE"
            );
            log.info("Scheduled data retention task completed successfully.");
        } catch (Exception ex) {
            log.error("Error during scheduled data retention cleanup: {}", ex.getMessage(), ex);
        }
    }
}
