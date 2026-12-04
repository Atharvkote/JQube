package net.jqube.server.models.pipeline;

import jakarta.persistence.*;
import lombok.*;
import net.jqube.server.enums.BuildTool;
import net.jqube.server.enums.RepositoryProvider;
import net.jqube.server.models.qube.Qube;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "qube_pipelines")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class QubePipeline {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "qube_id", nullable = false)
    private Qube qube;

    @Column(nullable = false)
    private String name;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(name = "repository_provider", nullable = false)
    @Builder.Default
    private RepositoryProvider repositoryProvider = RepositoryProvider.GITHUB;

    @Column(name = "repository_full_name", nullable = false)
    private String repositoryFullName;

    @Column(nullable = false)
    @Builder.Default
    private String branch = "main";

    @Enumerated(EnumType.STRING)
    @Column(name = "build_tool", nullable = false)
    @Builder.Default
    private BuildTool buildTool = BuildTool.MAVEN;

    @Column(name = "build_command", length = 1000)
    private String buildCommand;

    @Column(name = "test_command", length = 1000)
    private String testCommand;

    @Column(name = "working_directory")
    @Builder.Default
    private String workingDirectory = ".";

    @Column(name = "timeout_seconds", nullable = false)
    @Builder.Default
    private Integer timeoutSeconds = 600;

    @Column(name = "is_active", nullable = false)
    @Builder.Default
    private Boolean isActive = true;

    @Column(name = "created_by")
    private String createdBy;

    @Column(name = "created_at", nullable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    @Builder.Default
    private Instant updatedAt = Instant.now();

    @OneToMany(mappedBy = "pipeline", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    @OrderBy("stageOrder ASC")
    @Builder.Default
    private List<PipelineStage> stages = new ArrayList<>();

    @OneToMany(mappedBy = "pipeline", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    @Builder.Default
    private List<PipelineSecret> secrets = new ArrayList<>();

    @OneToMany(mappedBy = "pipeline", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    @Builder.Default
    private List<PipelineTrigger> triggers = new ArrayList<>();
}
