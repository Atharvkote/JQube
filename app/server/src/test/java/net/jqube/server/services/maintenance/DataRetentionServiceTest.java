package net.jqube.server.services.maintenance;

import net.jqube.server.services.maintenance.impls.DataRetentionServiceImpl;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.core.JdbcTemplate;

import java.sql.Timestamp;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
public class DataRetentionServiceTest {

    @Mock
    private JdbcTemplate jdbcTemplate;

    @InjectMocks
    private DataRetentionServiceImpl retentionService;

    @Test
    void testPurgeExpiredScanLogs() {
        when(jdbcTemplate.update(anyString(), any(Timestamp.class))).thenReturn(42);

        long deleted = retentionService.purgeExpiredScanLogs(90);

        assertEquals(42, deleted);
        verify(jdbcTemplate, times(1)).update(contains("DELETE FROM scan_logs"), any(Timestamp.class));
    }

    @Test
    void testPurgeExpiredWebhookDeliveries() {
        when(jdbcTemplate.update(anyString(), any(Timestamp.class))).thenReturn(15);

        long deleted = retentionService.purgeExpiredWebhookDeliveries(60);

        assertEquals(15, deleted);
        verify(jdbcTemplate, times(1)).update(contains("DELETE FROM github_webhook_deliveries"), any(Timestamp.class));
    }

    @Test
    void testExecuteScheduledRetentionCleanup() {
        when(jdbcTemplate.update(anyString(), any(Timestamp.class))).thenReturn(5);
        when(jdbcTemplate.update(contains("UPDATE data_retention_policies"))).thenReturn(1);

        retentionService.executeScheduledRetentionCleanup();

        verify(jdbcTemplate, atLeast(2)).update(anyString(), any(Timestamp.class));
        verify(jdbcTemplate, times(1)).update(contains("UPDATE data_retention_policies"));
    }
}
