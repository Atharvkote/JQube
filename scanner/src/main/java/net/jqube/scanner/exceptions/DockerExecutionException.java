package net.jqube.scanner.exceptions;

public class DockerExecutionException extends ScannerException {
    public DockerExecutionException(String message) {
        super(message);
    }

    public DockerExecutionException(String message, Throwable cause) {
        super(message, cause);
    }
}
