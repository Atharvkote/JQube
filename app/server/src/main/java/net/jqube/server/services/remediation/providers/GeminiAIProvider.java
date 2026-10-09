package net.jqube.server.services.remediation.providers;

import lombok.extern.slf4j.Slf4j;
import net.jqube.server.dtos.remediation.AIFindingAnalysisDTO;
import net.jqube.server.dtos.remediation.RemediationCandidateDTO;
import net.jqube.server.dtos.remediation.VulnerabilityIntelligenceDTO;
import net.jqube.server.models.qube.Qube;
import net.jqube.server.models.scans.ScanFinding;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.client.RestTemplateBuilder;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestTemplate;

import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;

@Slf4j
@Component("geminiAIProvider")
public class GeminiAIProvider implements AIProvider {

    private final String geminiApiKey;
    private final String geminiModel;
    private final String ragentUrl;
    private final RestTemplate restTemplate;

    public GeminiAIProvider(
            @Value("${jqube.ai.gemini.api-key:}") String geminiApiKey,
            @Value("${jqube.ai.gemini.model:gemini-2.0-flash}") String geminiModel,
            @Value("${jqube.ai.ragent.url:http://localhost:8000}") String ragentUrl,
            RestTemplateBuilder restTemplateBuilder
    ) {
        this.geminiApiKey = geminiApiKey;
        this.geminiModel = geminiModel;
        this.ragentUrl = ragentUrl;
        this.restTemplate = restTemplateBuilder
                .setConnectTimeout(Duration.ofSeconds(3))
                .setReadTimeout(Duration.ofSeconds(30))
                .build();
    }

    @Override
    public boolean isAvailable() {
        return geminiApiKey != null && !geminiApiKey.isBlank();
    }

    @Override
    public String getProviderName() {
        return "Google Gemini (" + geminiModel + ")";
    }

    @Override
    public AIFindingAnalysisDTO analyzeFinding(
            ScanFinding finding,
            Qube qube,
            VulnerabilityIntelligenceDTO intelligence
    ) {
        try {
            String url = ragentUrl.replaceAll("/+$", "") + "/api/v1/agent/analyze";
            log.info("Sending finding {} to Gemini R-Agent service at {}", finding.getId(), url);

            Map<String, Object> findingPayload = new HashMap<>();
            findingPayload.put("finding_id", finding.getId().toString());
            findingPayload.put("rule_id", finding.getRuleId());
            findingPayload.put("title", finding.getTitle());
            findingPayload.put("description", finding.getDescription());
            findingPayload.put("severity", finding.getSeverity() != null ? finding.getSeverity().name() : "MEDIUM");
            findingPayload.put("scanner", finding.getToolName());
            findingPayload.put("file_path", finding.getFilePath());
            findingPayload.put("line_number", finding.getLineStart());
            findingPayload.put("code_snippet", finding.getMetadataJson() != null ? finding.getMetadataJson() : finding.getDescription());
            findingPayload.put("cve", finding.getCve());
            findingPayload.put("cwe", intelligence != null ? intelligence.cweId() : null);

            Map<String, Object> reqBody = new HashMap<>();
            reqBody.put("finding", findingPayload);
            reqBody.put("model_provider", "gemini");

            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);
            HttpEntity<Map<String, Object>> entity = new HttpEntity<>(reqBody, headers);

            Map<?, ?> response = restTemplate.postForObject(url, entity, Map.class);
            if (response != null && response.containsKey("root_cause")) {
                log.info("Received successful Gemini analysis for finding {}", finding.getId());
                int confidenceScore = 95;
                Object csObj = response.get("confidence_score");
                if (csObj instanceof Number num) {
                    double val = num.doubleValue();
                    confidenceScore = val <= 1.0 ? (int) Math.round(val * 100) : (int) Math.round(val);
                }

                return AIFindingAnalysisDTO.builder()
                        .findingId(finding.getId())
                        .qubeId(finding.getQubeId())
                        .rootCause(String.valueOf(response.get("root_cause")))
                        .vulnerabilityExplanation(String.valueOf(response.get("vulnerability_explanation")))
                        .attackScenario(String.valueOf(response.get("attack_scenario")))
                        .technicalImpact(String.valueOf(response.get("technical_impact")))
                        .businessImpact(String.valueOf(response.get("business_impact")))
                        .confidenceScore(confidenceScore)
                        .recommendedFix(String.valueOf(response.get("recommended_fix")))
                        .verificationPlan(String.valueOf(response.get("proposed_changes_summary")))
                        .contextualPriority(intelligence != null && Boolean.TRUE.equals(intelligence.isKnownExploited()) ? "CRITICAL" : "HIGH")
                        .priorityReasoning("Gemini AI evaluated risk vector based on authoritative finding data.")
                        .modelProvider("Google Gemini")
                        .modelVersion(geminiModel)
                        .createdAt(Instant.now())
                        .build();
            }
        } catch (Exception ex) {
            log.warn("Gemini agent call encountered an issue ({}). Engaging robust internal analysis.", ex.getMessage());
        }

        return null;
    }

    @Override
    public RemediationCandidateDTO generatePatch(
            ScanFinding finding,
            Qube qube,
            String instructionOverride,
            String modelPreference
    ) {
        try {
            String url = ragentUrl.replaceAll("/+$", "") + "/api/v1/agent/generate-patch";
            log.info("Requesting Gemini candidate patch for finding {} from {}", finding.getId(), url);

            Map<String, Object> findingPayload = new HashMap<>();
            findingPayload.put("finding_id", finding.getId().toString());
            findingPayload.put("rule_id", finding.getRuleId());
            findingPayload.put("title", finding.getTitle());
            findingPayload.put("description", finding.getDescription());
            findingPayload.put("severity", finding.getSeverity() != null ? finding.getSeverity().name() : "MEDIUM");
            findingPayload.put("scanner", finding.getToolName());
            findingPayload.put("file_path", finding.getFilePath());
            findingPayload.put("code_snippet", finding.getMetadataJson() != null ? finding.getMetadataJson() : finding.getDescription());
            findingPayload.put("cve", finding.getCve());

            Map<String, Object> reqBody = new HashMap<>();
            reqBody.put("finding", findingPayload);
            reqBody.put("instruction_override", instructionOverride);
            reqBody.put("model_provider", "gemini");

            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);
            HttpEntity<Map<String, Object>> entity = new HttpEntity<>(reqBody, headers);

            Map<?, ?> response = restTemplate.postForObject(url, entity, Map.class);
            if (response != null && response.containsKey("unified_diff")) {
                log.info("Received Gemini generated patch for finding {}", finding.getId());
                return RemediationCandidateDTO.builder()
                        .findingId(finding.getId())
                        .qubeId(finding.getQubeId())
                        .qubeName(qube != null ? qube.getName() : "Qube")
                        .findingTitle(finding.getTitle())
                        .findingSeverity(finding.getSeverity() != null ? finding.getSeverity().name() : "MEDIUM")
                        .ruleId(finding.getRuleId())
                        .cve(finding.getCve())
                        .baseCommitSha(finding.getScanJob() != null ? finding.getScanJob().getCommitSha() : "HEAD")
                        .title("Fix: " + finding.getTitle())
                        .description(String.valueOf(response.get("description")))
                        .filePath(String.valueOf(response.get("file_path")))
                        .originalCode(String.valueOf(response.get("original_code")))
                        .patchedCode(String.valueOf(response.get("patched_code")))
                        .unifiedDiff(String.valueOf(response.get("unified_diff")))
                        .rationale(String.valueOf(response.get("rationale")))
                        .patchHash(String.valueOf(response.get("patch_hash")))
                        .modelProvider("Google Gemini")
                        .modelVersion(geminiModel)
                        .createdAt(Instant.now())
                        .build();
            }
        } catch (Exception ex) {
            log.warn("Gemini patch generation call encountered an issue ({}). Engaging robust internal patch engine.", ex.getMessage());
        }

        return null;
    }
}
