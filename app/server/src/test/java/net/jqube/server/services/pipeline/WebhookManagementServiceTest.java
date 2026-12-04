package net.jqube.server.services.pipeline;

import com.fasterxml.jackson.databind.ObjectMapper;
import net.jqube.server.dtos.pipeline.WebhookRegistrationDTO;
import net.jqube.server.enums.RepositoryProvider;
import net.jqube.server.enums.WebhookStatus;
import net.jqube.server.models.pipeline.QubePipeline;
import net.jqube.server.models.pipeline.WebhookRegistration;
import net.jqube.server.models.qube.Qube;
import net.jqube.server.repositories.GitHubWebhookDeliveryRepository;
import net.jqube.server.repositories.QubePipelineRepository;
import net.jqube.server.repositories.WebhookRegistrationRepository;
import net.jqube.server.services.pipeline.impls.WebhookManagementServiceImplementation;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
public class WebhookManagementServiceTest {

    @Mock
    private WebhookRegistrationRepository webhookRegistrationRepository;

    @Mock
    private QubePipelineRepository pipelineRepository;

    @Mock
    private GitHubWebhookDeliveryRepository webhookDeliveryRepository;

    @Mock
    private PipelineExecutionService pipelineExecutionService;

    @Spy
    private ObjectMapper objectMapper = new ObjectMapper();

    @InjectMocks
    private WebhookManagementServiceImplementation webhookService;

    private UUID pipelineId;
    private QubePipeline pipeline;

    @BeforeEach
    void setUp() {
        pipelineId = UUID.randomUUID();
        pipeline = QubePipeline.builder()
                .id(pipelineId)
                .name("Prod-CI")
                .repositoryFullName("acme/security-app")
                .repositoryProvider(RepositoryProvider.GITHUB)
                .branch("main")
                .qube(Qube.builder().id(UUID.randomUUID()).name("RepoQube").build())
                .build();
    }

    @Test
    void testRegisterWebhook_GeneratesHmacSecretAndUrl() {
        when(pipelineRepository.findById(pipelineId)).thenReturn(Optional.of(pipeline));
        when(webhookRegistrationRepository.findByPipelineId(pipelineId)).thenReturn(Optional.empty());
        when(webhookRegistrationRepository.save(any(WebhookRegistration.class))).thenAnswer(inv -> {
            WebhookRegistration reg = inv.getArgument(0);
            reg.setId(UUID.randomUUID());
            return reg;
        });

        WebhookRegistrationDTO result = webhookService.registerWebhook(pipelineId, "https://api.jqube.io", "admin");

        assertNotNull(result);
        assertEquals(pipelineId, result.getPipelineId());
        assertEquals("acme/security-app", result.getRepositoryFullName());
        assertTrue(result.getWebhookUrl().contains(pipelineId.toString()));
        assertEquals(WebhookStatus.ACTIVE, result.getStatus());
    }

    @Test
    void testVerifyHmacSignature_ValidAndTampered() throws Exception {
        String secret = "0123456789abcdef0123456789abcdef";
        byte[] payload = "{\"ref\":\"refs/heads/main\",\"after\":\"a1b2c3d4e5f6\"}".getBytes(StandardCharsets.UTF_8);

        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        String validSignature = "sha256=" + HexFormat.of().formatHex(mac.doFinal(payload));

        assertTrue(webhookService.verifyHmacSignature(payload, validSignature, secret));
        assertFalse(webhookService.verifyHmacSignature(payload, "sha256=invalid-tampered-signature", secret));
        assertFalse(webhookService.verifyHmacSignature(payload, "malformed-prefix", secret));
    }

    @Test
    void testProcessIncomingWebhook_DispatchesExecutionOnPush() throws Exception {
        String secret = "secret1234567890abcdef1234567890";
        byte[] payload = "{\"ref\":\"refs/heads/main\",\"after\":\"c0ffee1234567890abcdef1234567890abcdef12\"}".getBytes(StandardCharsets.UTF_8);

        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        String signatureHeader = "sha256=" + HexFormat.of().formatHex(mac.doFinal(payload));

        WebhookRegistration reg = WebhookRegistration.builder()
                .id(UUID.randomUUID())
                .pipeline(pipeline)
                .repositoryFullName("acme/security-app")
                .webhookSecret(secret)
                .status(WebhookStatus.ACTIVE)
                .build();

        when(webhookRegistrationRepository.findByPipelineId(pipelineId)).thenReturn(Optional.of(reg));
        when(webhookDeliveryRepository.existsByDeliveryGuid("guid-123")).thenReturn(false);

        webhookService.processIncomingWebhook(pipelineId, "guid-123", "push", signatureHeader, payload);

        verify(pipelineExecutionService, times(1)).triggerExecution(
                eq(pipelineId),
                argThat(req -> "c0ffee1234567890abcdef1234567890abcdef12".equals(req.getCommitSha()) && "main".equals(req.getBranch())),
                eq("webhook:github")
        );
        verify(webhookDeliveryRepository, times(1)).save(any());
    }

    @Test
    void testProcessIncomingWebhook_DuplicateGuidHandledIdempotently() {
        String secret = "secret1234567890abcdef1234567890";
        byte[] payload = "{\"ref\":\"refs/heads/main\"}".getBytes(StandardCharsets.UTF_8);

        WebhookRegistration reg = WebhookRegistration.builder()
                .id(UUID.randomUUID())
                .pipeline(pipeline)
                .webhookSecret(secret)
                .status(WebhookStatus.ACTIVE)
                .build();

        when(webhookRegistrationRepository.findByPipelineId(pipelineId)).thenReturn(Optional.of(reg));
        when(webhookDeliveryRepository.existsByDeliveryGuid("duplicate-guid")).thenReturn(true);

        // Compute valid signature
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            String sig = "sha256=" + HexFormat.of().formatHex(mac.doFinal(payload));

            webhookService.processIncomingWebhook(pipelineId, "duplicate-guid", "push", sig, payload);

            // Should acknowledge idempotently without triggering duplicate execution
            verify(pipelineExecutionService, never()).triggerExecution(any(), any(), any());
        } catch (Exception e) {
            fail(e);
        }
    }
}
