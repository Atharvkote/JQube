package net.jqube.server.services.pipeline;

import net.jqube.server.dtos.pipeline.PipelineExecutionDTO;
import net.jqube.server.dtos.pipeline.TriggerPipelineRequest;
import net.jqube.server.dtos.remediation.SecurityPolicyDTO;
import net.jqube.server.enums.PipelineStageType;
import net.jqube.server.enums.PipelineStatus;
import net.jqube.server.enums.PolicyDecision;
import net.jqube.server.models.pipeline.PipelineExecution;
import net.jqube.server.models.pipeline.PipelineStage;
import net.jqube.server.models.pipeline.PipelineStageExecution;
import net.jqube.server.models.pipeline.QubePipeline;
import net.jqube.server.models.qube.Qube;
import net.jqube.server.repositories.*;
import net.jqube.server.security.crypto.EncryptionService;
import net.jqube.server.services.pipeline.impls.PipelineExecutionServiceImpl;
import net.jqube.server.services.remediation.SecurityPolicyService;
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
public class PipelineExecutionServiceTest {

    @Mock
    private PipelineExecutionRepository executionRepository;

    @Mock
    private PipelineStageExecutionRepository stageExecutionRepository;

    @Mock
    private PipelineArtifactRepository artifactRepository;

    @Mock
    private QubePipelineRepository pipelineRepository;

    @Mock
    private PipelineStageRepository stageRepository;

    @Mock
    private PipelineSecretRepository secretRepository;

    @Mock
    private ScanFindingRepository scanFindingRepository;

    @Mock
    private SecurityPolicyService securityPolicyService;

    @Mock
    private EncryptionService encryptionService;

    @Mock
    private com.fasterxml.jackson.databind.ObjectMapper objectMapper;

    @Mock
    private ScanJobRepository scanJobRepository;

    @Mock
    private ScanToolRunRepository scanToolRunRepository;

    @Mock
    private QubeMetricsRepository qubeMetricsRepository;

    @Mock
    private OutboxEventRepository outboxEventRepository;

    @Mock
    private org.springframework.amqp.rabbit.core.RabbitTemplate rabbitTemplate;

    @Mock
    private net.jqube.server.configs.properties.RabbitMQProperties rabbitMQProperties;

    @InjectMocks
    private PipelineExecutionServiceImpl executionService;

    private UUID pipelineId;
    private UUID qubeId;
    private QubePipeline pipeline;
    private Qube qube;

    @BeforeEach
    void setUp() {
        qubeId = UUID.randomUUID();
        qube = Qube.builder().id(qubeId).name("RepoQube").githubRepositoryId(123456L).build();

        pipelineId = UUID.randomUUID();
        pipeline = QubePipeline.builder()
                .id(pipelineId)
                .qube(qube)
                .name("Master-CI")
                .repositoryFullName("acme/repo")
                .branch("main")
                .isActive(true)
                .build();

        lenient().when(scanJobRepository.save(any())).thenAnswer(invocation -> {
            net.jqube.server.models.scans.ScanJob job = invocation.getArgument(0);
            return net.jqube.server.models.scans.ScanJob.builder()
                    .id(UUID.randomUUID())
                    .qubeId(job.getQubeId())
                    .repositoryId(job.getRepositoryId())
                    .commitSha(job.getCommitSha())
                    .build();
        });
    }

    @Test
    void testTriggerExecution_QueuesExecutionAndConfiguredStages() {
        TriggerPipelineRequest request = TriggerPipelineRequest.builder()
                .commitSha("abcdef1234567890abcdef1234567890abcdef12")
                .branch("main")
                .triggerType("MANUAL")
                .build();

        when(pipelineRepository.findById(pipelineId)).thenReturn(Optional.of(pipeline));
        when(executionRepository.findMaxExecutionNumberByPipelineId(pipelineId)).thenReturn(5L);

        UUID executionId = UUID.randomUUID();
        when(executionRepository.save(any(PipelineExecution.class))).thenAnswer(inv -> {
            PipelineExecution ex = inv.getArgument(0);
            ex.setId(executionId);
            return ex;
        });

        List<PipelineStage> stages = List.of(
                PipelineStage.builder().id(UUID.randomUUID()).stageType(PipelineStageType.CHECKOUT).stageName("Checkout").stageOrder(1).isEnabled(true).build(),
                PipelineStage.builder().id(UUID.randomUUID()).stageType(PipelineStageType.BUILD).stageName("Build").stageOrder(2).isEnabled(true).build()
        );
        when(stageRepository.findByPipelineIdOrderByStageOrderAsc(pipelineId)).thenReturn(stages);

        PipelineExecutionDTO result = executionService.triggerExecution(pipelineId, request, "dev-lead");

        assertNotNull(result);
        assertEquals(executionId, result.getId());
        assertEquals(6L, result.getExecutionNumber());
        assertEquals(PipelineStatus.QUEUED, result.getStatus());
        assertEquals("abcdef1234567890abcdef1234567890abcdef12", result.getCommitSha());

        verify(stageExecutionRepository, times(1)).saveAll(anyList());
    }

    @Test
    void testRunExecutionWorker_ExecutesStagesAndPassesEvidenceGate() {
        UUID executionId = UUID.randomUUID();
        PipelineExecution execution = PipelineExecution.builder()
                .id(executionId)
                .pipeline(pipeline)
                .qube(qube)
                .executionNumber(1L)
                .commitSha("abcdef123456")
                .branch("main")
                .status(PipelineStatus.QUEUED)
                .build();

        List<PipelineStageExecution> stageExecutions = List.of(
                PipelineStageExecution.builder().id(UUID.randomUUID()).execution(execution).stageType(PipelineStageType.CHECKOUT).stageName("Checkout").stageOrder(1).status(PipelineStatus.QUEUED).build(),
                PipelineStageExecution.builder().id(UUID.randomUUID()).execution(execution).stageType(PipelineStageType.BUILD).stageName("Build").stageOrder(2).status(PipelineStatus.QUEUED).build(),
                PipelineStageExecution.builder().id(UUID.randomUUID()).execution(execution).stageType(PipelineStageType.EVIDENCE_GATE).stageName("Evidence Gate").stageOrder(3).status(PipelineStatus.QUEUED).build()
        );

        when(executionRepository.findById(executionId)).thenReturn(Optional.of(execution));
        when(stageExecutionRepository.findByExecutionIdOrderByStageOrderAsc(executionId)).thenReturn(stageExecutions);

        SecurityPolicyDTO policy = SecurityPolicyDTO.builder()
                .policyName("Standard")
                .minSeverityGate("HIGH")
                .requireBuild(true)
                .build();
        when(securityPolicyService.getEffectivePolicyForQube(qubeId)).thenReturn(policy);

        executionService.runExecutionWorker(executionId);

        assertEquals(PipelineStatus.SUCCESS, execution.getStatus());
        assertEquals(PolicyDecision.PASSED, execution.getPolicyDecision());
        assertTrue(execution.getEvidenceGatePassed());
        assertNotNull(execution.getCompletedAt());
    }

    @Test
    void testCancelExecution_CancelsRunningExecution() {
        UUID executionId = UUID.randomUUID();
        PipelineExecution execution = PipelineExecution.builder()
                .id(executionId)
                .pipeline(pipeline)
                .qube(qube)
                .executionNumber(1L)
                .status(PipelineStatus.RUNNING)
                .build();

        when(executionRepository.findById(executionId)).thenReturn(Optional.of(execution));
        when(executionRepository.save(any(PipelineExecution.class))).thenAnswer(inv -> inv.getArgument(0));

        PipelineExecutionDTO cancelled = executionService.cancelExecution(executionId, "operator");

        assertEquals(PipelineStatus.CANCELLED, cancelled.getStatus());
    }

    @Test
    void testDeleteExecution_DeletesFindingsAndExecution() {
        UUID executionId = UUID.randomUUID();
        UUID scanJobId = UUID.randomUUID();
        PipelineExecution execution = PipelineExecution.builder()
                .id(executionId)
                .pipeline(pipeline)
                .qube(qube)
                .summaryJson("{\"scanJobId\":\"" + scanJobId + "\"}")
                .build();

        when(executionRepository.findById(executionId)).thenReturn(Optional.of(execution));

        executionService.deleteExecution(executionId);

        verify(scanFindingRepository, atLeastOnce()).deleteByScanJobId(scanJobId);
        verify(scanToolRunRepository, atLeastOnce()).deleteByScanJobId(scanJobId);
        verify(executionRepository).delete(execution);
    }
}
