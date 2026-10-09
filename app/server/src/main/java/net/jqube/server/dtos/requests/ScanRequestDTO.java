package net.jqube.server.dtos.requests;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import net.jqube.server.enums.ScanType;

public record ScanRequestDTO(
        @Size(max = 64, message = "commitSha must not exceed 64 characters")
        String commitSha,

        ScanType scanType
) {
}
