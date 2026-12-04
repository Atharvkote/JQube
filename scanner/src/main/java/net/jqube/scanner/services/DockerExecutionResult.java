package net.jqube.scanner.services;

import lombok.Builder;
import lombok.Getter;

import java.util.List;

@Getter
@Builder
public class DockerExecutionResult {
    private final int exitCode;
    private final long durationMs;
    private final boolean timedOut;
    private final List<String> stdoutLines;
    private final List<String> stderrLines;
}
