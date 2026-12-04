package net.jqube.scanner.services;

import lombok.Builder;
import lombok.Getter;

import java.io.File;
import java.util.UUID;

@Getter
@Builder
public class WorkspaceContext {
    private final UUID jobId;
    private final UUID qubeId;
    private final File sourcesDir;
    private final File reportsDir;
    private final String resolvedCommitSha;
}
