package net.jqube.server.enums;

public enum DeliveryStatus {
    PENDING,
    BRANCH_CREATED,
    COMMITTED,
    PR_OPENED,
    FAILED,
    REBASE_REQUIRED,
    STALE,
    SUPERSEDED
}
