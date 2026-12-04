package net.jqube.scanner.models.gitleaks;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Data;

import java.util.List;

@Data
@JsonIgnoreProperties(ignoreUnknown = true)
public class GitleaksFinding {

    @JsonProperty("Description")
    private String description;

    @JsonProperty("StartLine")
    private Integer startLine;

    @JsonProperty("EndLine")
    private Integer endLine;

    @JsonProperty("StartColumn")
    private Integer startColumn;

    @JsonProperty("EndColumn")
    private Integer endColumn;

    @JsonProperty("Match")
    private String match;

    @JsonProperty("Secret")
    private String secret;

    @JsonProperty("File")
    private String file;

    @JsonProperty("Commit")
    private String commit;

    @JsonProperty("RuleID")
    private String ruleId;

    @JsonProperty("Fingerprint")
    private String fingerprint;

    @JsonProperty("Tags")
    private List<String> tags;
}
