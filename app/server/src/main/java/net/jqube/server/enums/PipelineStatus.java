package net.jqube.server.enums;

public enum PipelineStatus {
    QUEUED,
    INITIALIZING,
    RUNNING,
    SUCCESS,
    FAILED,
    CANCEL_REQUESTED,
    CANCELLED,
    TIMED_OUT,
    BLOCKED
}
