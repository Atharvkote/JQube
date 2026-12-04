package net.jqube.scanner.models.report;

import lombok.Builder;
import lombok.Getter;
import net.jqube.scanner.enums.ToolExecutionStatus;

import java.io.File;
import java.util.Collections;
import java.util.List;

@Getter
@Builder
public class ToolExecutionResult {
    private final String toolName;
    private final ToolExecutionStatus status;
    private final long durationMs;
    private final Integer exitCode;
    private final File reportFile;
    private final String errorMessage;
    @Builder.Default
    private final List<ScanSummaryReport.NormalizedFinding> findings = Collections.emptyList();
}
