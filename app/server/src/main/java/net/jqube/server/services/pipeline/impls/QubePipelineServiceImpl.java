package net.jqube.server.services.pipeline.impls;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.dtos.pipeline.*;
import net.jqube.server.enums.BuildTool;
import net.jqube.server.enums.PipelineStageType;
import net.jqube.server.enums.RepositoryProvider;
import net.jqube.server.models.pipeline.*;
import net.jqube.server.models.qube.Qube;
import net.jqube.server.repositories.*;
import net.jqube.server.security.crypto.EncryptionService;
import net.jqube.server.services.pipeline.QubePipelineService;
import net.jqube.server.services.pipeline.WebhookManagementService;
import org.springframework.context.annotation.Lazy;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class QubePipelineServiceImpl implements QubePipelineService {

    private final QubePipelineRepository pipelineRepository;
    private final PipelineStageRepository stageRepository;
    private final PipelineSecretRepository secretRepository;
    private final PipelineTriggerRepository triggerRepository;
    private final WebhookRegistrationRepository webhookRegistrationRepository;
    private final QubeRepository qubeRepository;
    private final EncryptionService encryptionService;

    @Override
    @Transactional
    public QubePipelineDTO createPipeline(CreatePipelineRequest request, String username) {
        validateConfiguration(request);

        Qube qube = qubeRepository.findById(request.getQubeId())
                .orElseThrow(() -> new IllegalArgumentException("Qube not found: " + request.getQubeId()));

        if (pipelineRepository.existsByQubeIdAndName(qube.getId(), request.getName())) {
            throw new IllegalArgumentException("A pipeline with name '" + request.getName() + "' already exists for this Qube.");
        }

        // Apply default build commands if not provided
        String buildCommand = request.getBuildCommand();
        String testCommand = request.getTestCommand();
        if (buildCommand == null || buildCommand.isBlank()) {
            buildCommand = getDefaultBuildCommand(request.getBuildTool());
        }
        if (testCommand == null || testCommand.isBlank()) {
            testCommand = getDefaultTestCommand(request.getBuildTool());
        }

        QubePipeline pipeline = QubePipeline.builder()
                .qube(qube)
                .name(request.getName().trim())
                .description(request.getDescription())
                .repositoryProvider(request.getRepositoryProvider() != null ? request.getRepositoryProvider() : RepositoryProvider.GITHUB)
                .repositoryFullName(request.getRepositoryFullName().trim())
                .branch(request.getBranch() != null && !request.getBranch().isBlank() ? request.getBranch().trim() : "main")
                .buildTool(request.getBuildTool() != null ? request.getBuildTool() : BuildTool.MAVEN)
                .buildCommand(buildCommand)
                .testCommand(testCommand)
                .workingDirectory(request.getWorkingDirectory() != null && !request.getWorkingDirectory().isBlank() ? request.getWorkingDirectory() : ".")
                .timeoutSeconds(request.getTimeoutSeconds() != null && request.getTimeoutSeconds() > 0 ? request.getTimeoutSeconds() : 600)
                .isActive(true)
                .createdBy(username != null ? username : "system")
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();

        QubePipeline savedPipeline = pipelineRepository.save(pipeline);

        // 1. Persist Configured or Default Stages
        List<PipelineStage> stagesToSave = new ArrayList<>();
        if (request.getStages() != null && !request.getStages().isEmpty()) {
            int order = 1;
            for (PipelineStageDTO stageDto : request.getStages()) {
                stagesToSave.add(PipelineStage.builder()
                        .pipeline(savedPipeline)
                        .stageType(stageDto.getStageType())
                        .stageName(stageDto.getStageName() != null ? stageDto.getStageName() : stageDto.getStageType().name())
                        .stageOrder(order++)
                        .isEnabled(stageDto.getIsEnabled() != null ? stageDto.getIsEnabled() : true)
                        .isMandatory(stageDto.getIsMandatory() != null ? stageDto.getIsMandatory() : true)
                        .commandOverride(stageDto.getCommandOverride())
                        .configJson(stageDto.getConfigJson())
                        .createdAt(Instant.now())
                        .build());
            }
        } else {
            stagesToSave = createDefaultStages(savedPipeline);
        }
        stageRepository.saveAll(stagesToSave);

        // 2. Persist Encrypted Secrets
        if (request.getSecrets() != null && !request.getSecrets().isEmpty()) {
            List<PipelineSecret> secretsToSave = new ArrayList<>();
            for (PipelineSecretDTO secretDto : request.getSecrets()) {
                if (secretDto.getSecretKey() != null && !secretDto.getSecretKey().isBlank()
                        && secretDto.getSecretValue() != null && !secretDto.getSecretValue().isBlank()) {
                    String encrypted = encryptionService.encrypt(secretDto.getSecretValue());
                    secretsToSave.add(PipelineSecret.builder()
                            .pipeline(savedPipeline)
                            .secretKey(secretDto.getSecretKey().trim())
                            .encryptedValue(encrypted)
                            .isMasked(true)
                            .createdAt(Instant.now())
                            .updatedAt(Instant.now())
                            .build());
                }
            }
            secretRepository.saveAll(secretsToSave);
        }

        // 3. Persist Triggers
        if (request.getTriggers() != null && !request.getTriggers().isEmpty()) {
            List<PipelineTrigger> triggersToSave = new ArrayList<>();
            for (PipelineTriggerDTO triggerDto : request.getTriggers()) {
                triggersToSave.add(PipelineTrigger.builder()
                        .pipeline(savedPipeline)
                        .triggerType(triggerDto.getTriggerType())
                        .branchFilter(triggerDto.getBranchFilter() != null ? triggerDto.getBranchFilter() : savedPipeline.getBranch())
                        .isEnabled(triggerDto.getIsEnabled() != null ? triggerDto.getIsEnabled() : true)
                        .createdAt(Instant.now())
                        .build());
            }
            triggerRepository.saveAll(triggersToSave);
        }

        log.info("Created pipeline '{}' (id: {}) for Qube '{}'", savedPipeline.getName(), savedPipeline.getId(), qube.getName());
        return mapToDTO(savedPipeline);
    }

    @Override
    @Transactional
    public QubePipelineDTO updatePipeline(UUID pipelineId, CreatePipelineRequest request, String username) {
        validateConfiguration(request);

        QubePipeline pipeline = pipelineRepository.findById(pipelineId)
                .orElseThrow(() -> new IllegalArgumentException("Pipeline not found: " + pipelineId));

        pipeline.setName(request.getName().trim());
        pipeline.setDescription(request.getDescription());
        if (request.getRepositoryProvider() != null) {
            pipeline.setRepositoryProvider(request.getRepositoryProvider());
        }
        pipeline.setRepositoryFullName(request.getRepositoryFullName().trim());
        pipeline.setBranch(request.getBranch() != null ? request.getBranch().trim() : "main");
        if (request.getBuildTool() != null) {
            pipeline.setBuildTool(request.getBuildTool());
        }
        pipeline.setBuildCommand(request.getBuildCommand());
        pipeline.setTestCommand(request.getTestCommand());
        pipeline.setWorkingDirectory(request.getWorkingDirectory());
        if (request.getTimeoutSeconds() != null) {
            pipeline.setTimeoutSeconds(request.getTimeoutSeconds());
        }
        pipeline.setUpdatedAt(Instant.now());

        QubePipeline saved = pipelineRepository.save(pipeline);

        // Update Stages
        if (request.getStages() != null && !request.getStages().isEmpty()) {
            stageRepository.deleteByPipelineId(pipelineId);
            List<PipelineStage> newStages = new ArrayList<>();
            int order = 1;
            for (PipelineStageDTO s : request.getStages()) {
                newStages.add(PipelineStage.builder()
                        .pipeline(saved)
                        .stageType(s.getStageType())
                        .stageName(s.getStageName() != null ? s.getStageName() : s.getStageType().name())
                        .stageOrder(order++)
                        .isEnabled(s.getIsEnabled() != null ? s.getIsEnabled() : true)
                        .isMandatory(s.getIsMandatory() != null ? s.getIsMandatory() : true)
                        .commandOverride(s.getCommandOverride())
                        .configJson(s.getConfigJson())
                        .createdAt(Instant.now())
                        .build());
            }
            stageRepository.saveAll(newStages);
        }

        // Update Secrets if new ones provided
        if (request.getSecrets() != null && !request.getSecrets().isEmpty()) {
            for (PipelineSecretDTO secretDto : request.getSecrets()) {
                if (secretDto.getSecretKey() != null && secretDto.getSecretValue() != null && !secretDto.getSecretValue().isBlank()) {
                    Optional<PipelineSecret> existing = secretRepository.findByPipelineIdAndSecretKey(pipelineId, secretDto.getSecretKey());
                    String encrypted = encryptionService.encrypt(secretDto.getSecretValue());
                    if (existing.isPresent()) {
                        PipelineSecret sec = existing.get();
                        sec.setEncryptedValue(encrypted);
                        sec.setUpdatedAt(Instant.now());
                        secretRepository.save(sec);
                    } else {
                        secretRepository.save(PipelineSecret.builder()
                                .pipeline(saved)
                                .secretKey(secretDto.getSecretKey().trim())
                                .encryptedValue(encrypted)
                                .isMasked(true)
                                .createdAt(Instant.now())
                                .updatedAt(Instant.now())
                                .build());
                    }
                }
            }
        }

        return mapToDTO(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public QubePipelineDTO getPipeline(UUID pipelineId) {
        QubePipeline pipeline = pipelineRepository.findById(pipelineId)
                .orElseThrow(() -> new IllegalArgumentException("Pipeline not found: " + pipelineId));
        return mapToDTO(pipeline);
    }

    @Override
    @Transactional(readOnly = true)
    public Page<QubePipelineDTO> getPipelinesByQube(UUID qubeId, Pageable pageable) {
        return pipelineRepository.findByQubeId(qubeId, pageable).map(this::mapToDTO);
    }

    @Override
    @Transactional(readOnly = true)
    public Page<QubePipelineDTO> getAllPipelines(Pageable pageable) {
        return pipelineRepository.findAll(pageable).map(this::mapToDTO);
    }

    @Override
    @Transactional
    public void deletePipeline(UUID pipelineId) {
        QubePipeline pipeline = pipelineRepository.findById(pipelineId)
                .orElseThrow(() -> new IllegalArgumentException("Pipeline not found: " + pipelineId));
        pipelineRepository.delete(pipeline);
        log.info("Deleted pipeline id: {}", pipelineId);
    }

    @Override
    public void validateConfiguration(CreatePipelineRequest request) {
        if (request.getQubeId() == null) {
            throw new IllegalArgumentException("Target Qube workspace ID is required.");
        }
        if (request.getName() == null || request.getName().trim().isBlank()) {
            throw new IllegalArgumentException("Pipeline name cannot be empty.");
        }
        if (request.getRepositoryFullName() == null || !request.getRepositoryFullName().contains("/")) {
            throw new IllegalArgumentException("Valid repository full name ('owner/repo') is required.");
        }
        if (request.getTimeoutSeconds() != null && (request.getTimeoutSeconds() < 30 || request.getTimeoutSeconds() > 3600)) {
            throw new IllegalArgumentException("Pipeline timeout must be between 30 and 3600 seconds.");
        }
    }

    private List<PipelineStage> createDefaultStages(QubePipeline pipeline) {
        PipelineStageType[] defaultTypes = {
                PipelineStageType.CHECKOUT,
                PipelineStageType.DEPENDENCY_INSTALL,
                PipelineStageType.BUILD,
                PipelineStageType.UNIT_TESTS,
                PipelineStageType.SAST,
                PipelineStageType.SCA,
                PipelineStageType.SECRET_SCAN,
                PipelineStageType.POLICY_EVALUATION,
                PipelineStageType.EVIDENCE_GATE
        };

        List<PipelineStage> stages = new ArrayList<>();
        int order = 1;
        for (PipelineStageType type : defaultTypes) {
            stages.add(PipelineStage.builder()
                    .pipeline(pipeline)
                    .stageType(type)
                    .stageName(formatStageName(type))
                    .stageOrder(order++)
                    .isEnabled(true)
                    .isMandatory(type != PipelineStageType.SECRET_SCAN)
                    .createdAt(Instant.now())
                    .build());
        }
        return stages;
    }

    private String formatStageName(PipelineStageType type) {
        return switch (type) {
            case CHECKOUT -> "Source Checkout";
            case DEPENDENCY_INSTALL -> "Install Dependencies";
            case BUILD -> "Compile & Build";
            case UNIT_TESTS -> "Unit & Integration Tests";
            case SAST -> "Static Application Security Testing";
            case SCA -> "Software Composition Analysis";
            case SECRET_SCAN -> "Secrets & Credentials Audit";
            case CONTAINER_SCAN -> "Container Image Vulnerability Scan";
            case DAST -> "Dynamic API Security Testing";
            case POLICY_EVALUATION -> "Security Policy Enforcement";
            case EVIDENCE_GATE -> "Evidence Gate Verification Seal";
        };
    }

    private String getDefaultBuildCommand(BuildTool tool) {
        if (tool == null) return "mvn compile -DskipTests -B";
        return switch (tool) {
            case MAVEN -> "mvn compile -DskipTests -B";
            case GRADLE -> "./gradlew classes -x test";
            case NPM -> "npm run build";
            case PNPM -> "pnpm build";
            case YARN -> "yarn build";
            case PYTHON -> "python -m compileall .";
            case GO -> "go build ./...";
            case CARGO -> "cargo build --release";
            case DOTNET -> "dotnet build";
            case DOCKER -> "docker build -t app:latest .";
        };
    }

    private String getDefaultTestCommand(BuildTool tool) {
        if (tool == null) return "mvn test -B";
        return switch (tool) {
            case MAVEN -> "mvn test -B";
            case GRADLE -> "./gradlew test";
            case NPM -> "npm test";
            case PNPM -> "pnpm test";
            case YARN -> "yarn test";
            case PYTHON -> "pytest";
            case GO -> "go test ./...";
            case CARGO -> "cargo test";
            case DOTNET -> "dotnet test";
            case DOCKER -> "docker run --rm app:latest test";
        };
    }

    private QubePipelineDTO mapToDTO(QubePipeline pipeline) {
        List<PipelineStageDTO> stageDTOs = stageRepository.findByPipelineIdOrderByStageOrderAsc(pipeline.getId())
                .stream()
                .map(s -> PipelineStageDTO.builder()
                        .id(s.getId())
                        .stageType(s.getStageType())
                        .stageName(s.getStageName())
                        .stageOrder(s.getStageOrder())
                        .isEnabled(s.getIsEnabled())
                        .isMandatory(s.getIsMandatory())
                        .commandOverride(s.getCommandOverride())
                        .configJson(s.getConfigJson())
                        .build())
                .toList();

        List<PipelineSecretDTO> secretDTOs = secretRepository.findByPipelineId(pipeline.getId())
                .stream()
                .map(sec -> PipelineSecretDTO.builder()
                        .id(sec.getId())
                        .secretKey(sec.getSecretKey())
                        .isMasked(true)
                        .build())
                .toList();

        List<PipelineTriggerDTO> triggerDTOs = triggerRepository.findByPipelineId(pipeline.getId())
                .stream()
                .map(t -> PipelineTriggerDTO.builder()
                        .id(t.getId())
                        .triggerType(t.getTriggerType())
                        .branchFilter(t.getBranchFilter())
                        .isEnabled(t.getIsEnabled())
                        .build())
                .toList();

        WebhookRegistrationDTO webhookDTO = webhookRegistrationRepository.findByPipelineId(pipeline.getId())
                .map(w -> WebhookRegistrationDTO.builder()
                        .id(w.getId())
                        .pipelineId(pipeline.getId())
                        .repositoryProvider(w.getRepositoryProvider())
                        .repositoryFullName(w.getRepositoryFullName())
                        .externalWebhookId(w.getExternalWebhookId())
                        .webhookUrl(w.getWebhookUrl())
                        .status(w.getStatus())
                        .subscribedEvents(w.getSubscribedEvents())
                        .lastDeliveryAt(w.getLastDeliveryAt())
                        .lastDeliveryStatus(w.getLastDeliveryStatus())
                        .build())
                .orElse(null);

        return QubePipelineDTO.builder()
                .id(pipeline.getId())
                .qubeId(pipeline.getQube().getId())
                .name(pipeline.getName())
                .description(pipeline.getDescription())
                .repositoryProvider(pipeline.getRepositoryProvider())
                .repositoryFullName(pipeline.getRepositoryFullName())
                .branch(pipeline.getBranch())
                .buildTool(pipeline.getBuildTool())
                .buildCommand(pipeline.getBuildCommand())
                .testCommand(pipeline.getTestCommand())
                .workingDirectory(pipeline.getWorkingDirectory())
                .timeoutSeconds(pipeline.getTimeoutSeconds())
                .isActive(pipeline.getIsActive())
                .createdBy(pipeline.getCreatedBy())
                .createdAt(pipeline.getCreatedAt())
                .updatedAt(pipeline.getUpdatedAt())
                .stages(stageDTOs)
                .secrets(secretDTOs)
                .triggers(triggerDTOs)
                .webhook(webhookDTO)
                .build();
    }
}
