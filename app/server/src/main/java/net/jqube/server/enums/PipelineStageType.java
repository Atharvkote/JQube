package net.jqube.server.enums;

public enum PipelineStageType {
    CHECKOUT,
    DEPENDENCY_INSTALL,
    BUILD,
    UNIT_TESTS,
    SAST,
    SCA,
    SECRET_SCAN,
    CONTAINER_SCAN,
    DAST,
    POLICY_EVALUATION,
    EVIDENCE_GATE
}
