package net.jqube.scanner.models.semgrep;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.databind.JsonNode;
import lombok.Data;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Map;

@Data
@JsonIgnoreProperties(ignoreUnknown = true)
public class SemgrepReport {

    private List<SemgrepResult> results = Collections.emptyList();
    private List<Map<String, Object>> errors = Collections.emptyList();

    @Data
    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class SemgrepResult {
        @JsonProperty("check_id")
        private String checkId;
        private String path;
        private SemgrepPosition start;
        private SemgrepPosition end;
        private SemgrepExtra extra;
    }

    @Data
    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class SemgrepPosition {
        private Integer line;
        private Integer col;
    }

    @Data
    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class SemgrepExtra {
        private String message;
        private String severity;
        private Map<String, Object> metadata;
        private List<String> lines;

        @JsonSetter("lines")
        public void setLines(JsonNode linesNode) {
            if (linesNode == null || linesNode.isNull()) {
                this.lines = null;
            } else if (linesNode.isTextual()) {
                this.lines = Arrays.asList(linesNode.asText().split("\\R", -1));
            } else if (linesNode.isArray()) {
                List<String> parsed = new ArrayList<>();
                linesNode.forEach(item -> parsed.add(item.asText()));
                this.lines = parsed;
            }
        }
    }
}
