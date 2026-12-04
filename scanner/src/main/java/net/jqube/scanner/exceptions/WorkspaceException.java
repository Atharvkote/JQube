package net.jqube.scanner.exceptions;

public class WorkspaceException extends ScannerException {
    public WorkspaceException(String message) {
        super(message);
    }

    public WorkspaceException(String message, Throwable cause) {
        super(message, cause);
    }
}
