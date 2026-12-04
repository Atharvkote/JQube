package net.jqube.scanner.models.trivy;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Data;

import java.util.Collections;
import java.util.List;
import java.util.Map;

@Data
@JsonIgnoreProperties(ignoreUnknown = true)
public class TrivyReport {

    @JsonProperty("SchemaVersion")
    private Integer schemaVersion;

    @JsonProperty("ArtifactName")
    private String artifactName;

    @JsonProperty("ArtifactType")
    private String artifactType;

    @JsonProperty("Results")
    private List<TrivyResult> results = Collections.emptyList();

    @Data
    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class TrivyResult {
        @JsonProperty("Target")
        private String target;

        @JsonProperty("Class")
        private String resultClass;

        @JsonProperty("Type")
        private String type;

        @JsonProperty("Vulnerabilities")
        private List<TrivyVulnerability> vulnerabilities = Collections.emptyList();

        @JsonProperty("Misconfigurations")
        private List<TrivyMisconfiguration> misconfigurations = Collections.emptyList();
    }

    @Data
    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class TrivyVulnerability {
        @JsonProperty("VulnerabilityID")
        private String vulnerabilityId;

        @JsonProperty("PkgName")
        private String pkgName;

        @JsonProperty("InstalledVersion")
        private String installedVersion;

        @JsonProperty("FixedVersion")
        private String fixedVersion;

        @JsonProperty("Severity")
        private String severity;

        @JsonProperty("Title")
        private String title;

        @JsonProperty("Description")
        private String description;

        @JsonProperty("PrimaryURL")
        private String primaryUrl;

        @JsonProperty("CweIDs")
        private List<String> cweIds;

        @JsonProperty("CVSS")
        private Map<String, Object> cvss;

        @JsonProperty("Resolution")
        private String resolution;
    }

    @Data
    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class TrivyMisconfiguration {
        @JsonProperty("ID")
        private String id;

        @JsonProperty("Title")
        private String title;

        @JsonProperty("Description")
        private String description;

        @JsonProperty("Message")
        private String message;

        @JsonProperty("Severity")
        private String severity;

        @JsonProperty("Resolution")
        private String resolution;

        @JsonProperty("PrimaryURL")
        private String primaryUrl;

        @JsonProperty("CauseMetadata")
        private CauseMetadata causeMetadata;
    }

    @Data
    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class CauseMetadata {
        @JsonProperty("StartLine")
        private Integer startLine;

        @JsonProperty("EndLine")
        private Integer endLine;
    }
}
