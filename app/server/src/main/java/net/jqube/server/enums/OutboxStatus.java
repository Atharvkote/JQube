package net.jqube.server.enums;

public enum OutboxStatus {
    PENDING,
    PROCESSING,
    PUBLISHED,
    RETRY_SCHEDULED,
    DEAD_LETTERED,
    FAILED
}
