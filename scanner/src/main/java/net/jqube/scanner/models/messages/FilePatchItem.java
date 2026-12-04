package net.jqube.scanner.models.messages;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

@JsonIgnoreProperties(ignoreUnknown = true)
public record FilePatchItem(
        String filePath,
        String unifiedDiff,
        String patchHash,
        String changeType
) {}
