package net.jqube.scanner.exceptions;

public class ReportParsingException extends ScannerException {
    public ReportParsingException(String message) {
        super(message);
    }

    public ReportParsingException(String message, Throwable cause) {
        super(message, cause);
    }
}
