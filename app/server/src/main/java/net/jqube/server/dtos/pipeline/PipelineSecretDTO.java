package net.jqube.server.dtos.pipeline;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PipelineSecretDTO {
    private UUID id;
    private String secretKey;
    
    // Only accepted on creation/update, never returned in GET responses
    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    private String secretValue;
    
    private Boolean isMasked;
}
