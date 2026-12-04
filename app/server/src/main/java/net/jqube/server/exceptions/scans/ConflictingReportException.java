package net.jqube.server.exceptions.scans;

public class ConflictingReportException extends RuntimeException {
    public ConflictingReportException(String message) {
        super(message);
    }
}
