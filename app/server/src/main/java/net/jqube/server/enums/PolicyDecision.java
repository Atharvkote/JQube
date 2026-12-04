package net.jqube.server.enums;

public enum PolicyDecision {
    // Canonical Phase 3 Gate Decisions
    PASSED,
    FAILED,
    INCOMPLETE,
    BLOCKED,
    REQUIRES_REVIEW,
    EXPIRED,

    // Phase 1/2 Aliases for Backward Compatibility
    ACCEPTED,
    REJECTED,
    REQUIRES_HUMAN_REVIEW;

    public boolean isPassed() {
        return this == PASSED || this == ACCEPTED;
    }

    public boolean isFailed() {
        return this == FAILED || this == REJECTED;
    }

    public boolean requiresReview() {
        return this == REQUIRES_REVIEW || this == REQUIRES_HUMAN_REVIEW;
    }
}
