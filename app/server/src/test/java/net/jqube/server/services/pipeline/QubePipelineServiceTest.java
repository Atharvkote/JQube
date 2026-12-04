package net.jqube.server.services.pipeline;

import net.jqube.server.dtos.pipeline.CreatePipelineRequest;
import net.jqube.server.dtos.pipeline.PipelineSecretDTO;
import net.jqube.server.dtos.pipeline.QubePipelineDTO;
import net.jqube.server.enums.BuildTool;
import net.jqube.server.enums.RepositoryProvider;
import net.jqube.server.models.pipeline.QubePipeline;
import net.jqube.server.models.qube.Qube;
import net.jqube.server.repositories.*;
import net.jqube.server.security.crypto.EncryptionService;
import net.jqube.server.services.pipeline.impls.QubePipelineServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
public class QubePipelineServiceTest {

    @Mock
    private QubePipelineRepository pipelineRepository;

    @Mock
    private PipelineStageRepository stageRepository;

    @Mock
    private PipelineSecretRepository secretRepository;

    @Mock
    private PipelineTriggerRepository triggerRepository;

    @Mock
    private WebhookRegistrationRepository webhookRegistrationRepository;

    @Mock
    private QubeRepository qubeRepository;

    @Mock
    private EncryptionService encryptionService;

    @InjectMocks
    private QubePipelineServiceImpl pipelineService;

    private UUID qubeId;
    private Qube qube;

    @BeforeEach
    void setUp() {
        qubeId = UUID.randomUUID();
        qube = Qube.builder()
                .id(qubeId)
                .name("test-repo-qube")
                .repositoryOwner("acme")
                .repositoryName("security-app")
                .repositoryFullName("acme/security-app")
                .build();
    }

    @Test
    void testCreatePipeline_SuccessWithDefaultStagesAndEncryptedSecrets() {
        CreatePipelineRequest request = CreatePipelineRequest.builder()
                .qubeId(qubeId)
                .name("CI-Security-Pipeline")
                .description("Production automated CI pipeline")
                .repositoryProvider(RepositoryProvider.GITHUB)
                .repositoryFullName("acme/security-app")
                .branch("main")
                .buildTool(BuildTool.MAVEN)
                .buildCommand("mvn clean compile -DskipTests")
                .testCommand("mvn test")
                .timeoutSeconds(600)
                .secrets(List.of(PipelineSecretDTO.builder()
                        .secretKey("API_KEY")
                        .secretValue("super-secret-raw-value")
                        .build()))
                .build();

        when(qubeRepository.findById(qubeId)).thenReturn(Optional.of(qube));
        when(pipelineRepository.existsByQubeIdAndName(qubeId, "CI-Security-Pipeline")).thenReturn(false);
        when(encryptionService.encrypt("super-secret-raw-value")).thenReturn("ENCRYPTED_super-secret-raw-value");

        UUID pipelineId = UUID.randomUUID();
        when(pipelineRepository.save(any(QubePipeline.class))).thenAnswer(invocation -> {
            QubePipeline p = invocation.getArgument(0);
            p.setId(pipelineId);
            return p;
        });

        QubePipelineDTO result = pipelineService.createPipeline(request, "lead-dev");

        assertNotNull(result);
        assertEquals(pipelineId, result.getId());
        assertEquals("CI-Security-Pipeline", result.getName());
        assertEquals("acme/security-app", result.getRepositoryFullName());
        assertTrue(result.getIsActive());

        verify(stageRepository, times(1)).saveAll(anyList());
        verify(secretRepository, times(1)).saveAll(anyList());
        verify(encryptionService, times(1)).encrypt("super-secret-raw-value");
    }

    @Test
    void testCreatePipeline_DuplicateNameThrows() {
        CreatePipelineRequest request = CreatePipelineRequest.builder()
                .qubeId(qubeId)
                .name("Existing-Pipeline")
                .repositoryFullName("acme/security-app")
                .build();

        when(qubeRepository.findById(qubeId)).thenReturn(Optional.of(qube));
        when(pipelineRepository.existsByQubeIdAndName(qubeId, "Existing-Pipeline")).thenReturn(true);

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class, () ->
                pipelineService.createPipeline(request, "lead-dev"));

        assertTrue(ex.getMessage().contains("already exists"));
    }

    @Test
    void testValidateConfiguration_InvalidRepoThrows() {
        CreatePipelineRequest request = CreatePipelineRequest.builder()
                .qubeId(qubeId)
                .name("Pipeline")
                .repositoryFullName("invalid-name-without-slash")
                .build();

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class, () ->
                pipelineService.validateConfiguration(request));

        assertTrue(ex.getMessage().contains("owner/repo"));
    }
}
