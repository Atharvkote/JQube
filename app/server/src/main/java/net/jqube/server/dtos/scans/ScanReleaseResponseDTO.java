package net.jqube.server.dtos.scans;

public record ScanReleaseResponseDTO(
        boolean released,
        String message
) {
}
