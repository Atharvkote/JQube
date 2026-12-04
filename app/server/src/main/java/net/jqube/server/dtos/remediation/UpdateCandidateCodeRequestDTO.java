package net.jqube.server.dtos.remediation;

public record UpdateCandidateCodeRequestDTO(
        String patchedCode,
        String unifiedDiff,
        String rationale
) {}
