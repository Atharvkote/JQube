package net.jqube.scanner.scanners;

import net.jqube.scanner.models.report.ToolExecutionResult;
import net.jqube.scanner.services.WorkspaceContext;

public interface ToolScanner {
    String getToolName();
    ToolExecutionResult scan(WorkspaceContext context);
}
