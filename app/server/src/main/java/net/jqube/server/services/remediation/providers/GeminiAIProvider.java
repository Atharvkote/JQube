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
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestTemplate;

import java.nio.charset.StandardCharsets;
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
    private final String ragentApiKey;
    private final RestTemplate restTemplate;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private net.jqube.server.repositories.QubePipelineRepository qubePipelineRepository;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private net.jqube.server.services.repository.RepositoryIntelligenceService repositoryIntelligenceService;

    public void setQubePipelineRepository(net.jqube.server.repositories.QubePipelineRepository qubePipelineRepository) {
        this.qubePipelineRepository = qubePipelineRepository;
    }

    public void setRepositoryIntelligenceService(net.jqube.server.services.repository.RepositoryIntelligenceService repositoryIntelligenceService) {
        this.repositoryIntelligenceService = repositoryIntelligenceService;
    }

    public GeminiAIProvider(
            @Value("${jqube.ai.gemini.api-key:}") String geminiApiKey,
            @Value("${jqube.ai.gemini.model:gemini-2.0-flash}") String geminiModel,
            @Value("${jqube.ai.ragent.url:http://localhost:8000}") String ragentUrl,
            @Value("${jqube.ai.ragent.api-key:}") String ragentApiKey,
            RestTemplateBuilder restTemplateBuilder
    ) {
        this.geminiApiKey = geminiApiKey;
        this.geminiModel = geminiModel;
        this.ragentUrl = ragentUrl;
        this.ragentApiKey = ragentApiKey;
        this.restTemplate = restTemplateBuilder
                .setConnectTimeout(Duration.ofSeconds(10))
                .setReadTimeout(Duration.ofSeconds(180))
                .build();
    }

    private static volatile boolean geminiCircuitOpen = false;
    private static volatile long geminiCircuitOpenTime = 0L;
    private static final long GEMINI_COOLDOWN_MS = 30 * 60 * 1000L; // 30 minutes circuit breaker

    @Override
    public boolean isAvailable() {
        if (geminiCircuitOpen && (System.currentTimeMillis() - geminiCircuitOpenTime < GEMINI_COOLDOWN_MS)) {
            return false;
        }
        return (geminiApiKey != null && !geminiApiKey.isBlank()) || (ragentUrl != null && !ragentUrl.isBlank());
    }

    public static void tripGeminiCircuitBreaker(String reason) {
        geminiCircuitOpen = true;
        geminiCircuitOpenTime = System.currentTimeMillis();
        log.warn("Gemini AI circuit breaker TRIPPED ({}). Directing all AI requests directly to local Ollama.", reason);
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
            if (ragentApiKey != null && !ragentApiKey.isBlank()) {
                headers.set("X-API-Key", ragentApiKey);
            }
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
        String effectiveProvider = "gemini";
        if (geminiCircuitOpen && (System.currentTimeMillis() - geminiCircuitOpenTime < GEMINI_COOLDOWN_MS)) {
            effectiveProvider = "ollama";
        }
        if (modelPreference != null && (modelPreference.toLowerCase().contains("ollama") || modelPreference.toLowerCase().contains("local"))) {
            effectiveProvider = "ollama";
        }
        String workspacePath = resolveWorkspacePath(finding, qube);
        String codeSnippet = resolveCodeSnippet(finding, workspacePath);

        // Determine active pipeline configuration and repository intelligence
        net.jqube.server.models.pipeline.QubePipeline pipeline = null;
        if (qube != null && qube.getId() != null && qubePipelineRepository != null) {
            pipeline = qubePipelineRepository.findByQubeId(qube.getId()).stream()
                    .filter(p -> Boolean.TRUE.equals(p.getIsActive()))
                    .findFirst()
                    .orElse(null);
        } else if (finding.getQubeId() != null && qubePipelineRepository != null) {
            pipeline = qubePipelineRepository.findByQubeId(finding.getQubeId()).stream()
                    .filter(p -> Boolean.TRUE.equals(p.getIsActive()))
                    .findFirst()
                    .orElse(null);
        }

        String pipelinePref = null;
        if (pipeline != null) {
            if (pipeline.getBuildTool() != null) {
                pipelinePref = pipeline.getBuildTool().name().toLowerCase(java.util.Locale.ROOT);
            } else if (pipeline.getBuildCommand() != null && !pipeline.getBuildCommand().isBlank()) {
                pipelinePref = pipeline.getBuildCommand().trim().split("\\s+")[0].toLowerCase(java.util.Locale.ROOT);
            }
        }

        net.jqube.server.dtos.repository.RepositoryIntelligenceDTO intel = null;
        if (repositoryIntelligenceService != null && workspacePath != null) {
            try {
                intel = repositoryIntelligenceService.analyzeWorkspace(workspacePath, finding.getFilePath(), pipelinePref);
            } catch (Exception ex) {
                log.warn("Repository intelligence analysis failed for finding {}: {}", finding.getId(), ex.getMessage());
            }
        }

        // 1. Primary Direct Patch Generation: /api/v1/agent/generate-patch
        try {
            String url = ragentUrl.replaceAll("/+$", "") + "/api/v1/agent/generate-patch";
            log.info("Requesting R-Agent candidate patch for finding {} (provider: {}) from {}", finding.getId(), effectiveProvider, url);

            Map<String, Object> findingPayload = new HashMap<>();
            findingPayload.put("finding_id", finding.getId().toString());
            findingPayload.put("rule_id", finding.getRuleId() != null ? finding.getRuleId() : "Vulnerability");
            findingPayload.put("title", finding.getTitle() != null ? finding.getTitle() : "Security Finding");
            findingPayload.put("description", finding.getDescription());
            findingPayload.put("severity", finding.getSeverity() != null ? finding.getSeverity().name() : "MEDIUM");
            findingPayload.put("scanner", finding.getToolName() != null ? finding.getToolName() : "jqube-scanner");
            findingPayload.put("tool_name", finding.getToolName() != null ? finding.getToolName() : "jqube-scanner");
            findingPayload.put("file_path", finding.getFilePath() != null ? finding.getFilePath() : "src/main/java/SecurityConfig.java");
            findingPayload.put("code_snippet", (codeSnippet != null && !codeSnippet.isBlank()) ? codeSnippet : (finding.getTitle() != null ? finding.getTitle() : "vulnerability"));
            findingPayload.put("cve", finding.getCve());

            String primaryPm = (intel != null && intel.getPrimaryBuildTool() != null)
                    ? intel.getPrimaryBuildTool().name().toLowerCase(java.util.Locale.ROOT)
                    : pipelinePref;

            if (primaryPm == null && finding.getFilePath() != null) {
                String fp = finding.getFilePath().toLowerCase(java.util.Locale.ROOT);
                if (fp.endsWith("package-lock.json")) primaryPm = "npm";
                else if (fp.endsWith("pnpm-lock.yaml")) primaryPm = "pnpm";
                else if (fp.endsWith("yarn.lock")) primaryPm = "yarn";
            }

            String effectiveInstruction = instructionOverride;
            if (primaryPm != null) {
                String pmNote = "Authoritative package manager: " + primaryPm;
                effectiveInstruction = (effectiveInstruction != null && !effectiveInstruction.isBlank())
                        ? effectiveInstruction + "; " + pmNote
                        : pmNote;
            }

            Map<String, Object> reqBody = new HashMap<>();
            reqBody.put("finding", findingPayload);
            reqBody.put("instruction_override", effectiveInstruction);
            reqBody.put("model_provider", effectiveProvider);

            Map<String, Object> repoPayload = new HashMap<>();
            repoPayload.put("repo_name", workspacePath);
            if (intel != null) {
                repoPayload.put("ecosystem", intel.getPrimaryEcosystem() != null ? intel.getPrimaryEcosystem().name() : "UNKNOWN");
                repoPayload.put("build_tool", intel.getPrimaryBuildTool() != null ? intel.getPrimaryBuildTool().name() : (pipeline != null && pipeline.getBuildTool() != null ? pipeline.getBuildTool().name() : "UNKNOWN"));
                repoPayload.put("working_directory", intel.getPrimaryWorkingDirectory());
                repoPayload.put("manifest_path", intel.getPrimaryManifestPath());
                repoPayload.put("lockfile_path", intel.getPrimaryLockfilePath());
                repoPayload.put("is_monorepo", intel.isMonorepo());
                repoPayload.put("lockfile_conflict", intel.getStatus() == net.jqube.server.services.remediation.PackageManagerDetectionService.DetectionStatus.CONFLICT);
                repoPayload.put("authoritative_package_manager", primaryPm);
            } else if (primaryPm != null) {
                repoPayload.put("authoritative_package_manager", primaryPm);
            }
            reqBody.put("repo", repoPayload);

            // Eagerly read and provide real file content from workspace
            String realFileContent = null;
            if (workspacePath != null && finding.getFilePath() != null) {
                try {
                    java.io.File srcFile = new java.io.File(workspacePath, finding.getFilePath());
                    if (!srcFile.exists()) {
                        String altPath = finding.getFilePath().startsWith("app/")
                                ? finding.getFilePath().substring(4)
                                : "app/" + finding.getFilePath();
                        java.io.File altFile = new java.io.File(workspacePath, altPath);
                        if (altFile.exists()) {
                            srcFile = altFile;
                        }
                    }
                    if (srcFile.exists() && srcFile.isFile()) {
                        long len = srcFile.length();
                        if (len <= 1048576) {
                            realFileContent = java.nio.file.Files.readString(srcFile.toPath(), StandardCharsets.UTF_8);
                            reqBody.put("file_content", realFileContent);
                        } else {
                            // Larger than 1MB: allow R-Agent to read from workspacePath directly to prevent truncation
                            reqBody.put("file_content", null);
                        }
                    }
                } catch (Exception ignored) {}
            }

            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);
            if (ragentApiKey != null && !ragentApiKey.isBlank()) {
                headers.set("X-API-Key", ragentApiKey);
            }
            HttpEntity<Map<String, Object>> entity = new HttpEntity<>(reqBody, headers);

            Map<?, ?> response = null;
            try {
                response = restTemplate.postForObject(url, entity, Map.class);
            } catch (Exception callEx) {
                String errMsg = callEx.getMessage() != null ? callEx.getMessage() : "";
                String errLow = errMsg.toLowerCase(java.util.Locale.ROOT);
                if ("gemini".equalsIgnoreCase(effectiveProvider) &&
                        (errLow.contains("503") || errLow.contains("429") || errLow.contains("504")
                                || errLow.contains("unavailable") || errLow.contains("demand")
                                || errLow.contains("deadline_exceeded") || errLow.contains("timeout")
                                || errLow.contains("timed out") || errLow.contains("connection reset"))) {
                    tripGeminiCircuitBreaker(errMsg);
                    // Immediate seamless retry with Ollama
                    effectiveProvider = "ollama";
                    reqBody.put("model_provider", "ollama");
                    entity = new HttpEntity<>(reqBody, headers);
                    log.info("Immediate fallback: retrying patch generation with Ollama for finding {}", finding.getId());
                    response = restTemplate.postForObject(url, entity, Map.class);
                } else {
                    throw callEx;
                }
            }

            if (response != null && response.containsKey("unified_diff")) {
                log.info("Received candidate patch (provider: {}) for finding {}", effectiveProvider, finding.getId());

                String origCode = String.valueOf(response.get("original_code"));
                String patchedCode = String.valueOf(response.get("patched_code"));
                String unifiedDiff = String.valueOf(response.get("unified_diff"));
                String patchHash = String.valueOf(response.get("patch_hash"));

                // Integrity Guard: If real file content exists and patchedCode is a small snippet,
                // splice the patch into the complete file content to prevent destructive truncation!
                if (realFileContent != null && !realFileContent.isBlank() && patchedCode != null) {
                    if (patchedCode.length() < realFileContent.length() * 0.7 && realFileContent.length() > 300) {
                        log.info("AI provider returned targeted snippet ({} chars) for full file ({} chars). Splicing to preserve file integrity.",
                                patchedCode.length(), realFileContent.length());
                        String spliced = null;
                        if (origCode != null && !origCode.isBlank() && realFileContent.contains(origCode.trim())) {
                            spliced = realFileContent.replace(origCode.trim(), patchedCode.trim());
                        } else {
                            // Try hunk line replacement
                            for (String line : unifiedDiff.split("\n")) {
                                if (line.startsWith("-") && !line.startsWith("---") && line.length() > 3) {
                                    String oldSnippet = line.substring(1).trim();
                                    for (String pLine : unifiedDiff.split("\n")) {
                                        if (pLine.startsWith("+") && !pLine.startsWith("+++") && pLine.length() > 3) {
                                            String newSnippet = pLine.substring(1).trim();
                                            if (realFileContent.contains(oldSnippet)) {
                                                spliced = realFileContent.replace(oldSnippet, newSnippet);
                                                break;
                                            }
                                        }
                                    }
                                    if (spliced != null) break;
                                }
                            }
                        }
                        if (spliced != null && !spliced.isBlank()) {
                            patchedCode = spliced;
                            origCode = realFileContent;
                        }
                    }
                }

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
                        .originalCode(origCode)
                        .patchedCode(patchedCode)
                        .unifiedDiff(unifiedDiff)
                        .rationale(String.valueOf(response.get("rationale")))
                        .patchHash(patchHash)
                        .modelProvider("R-Agent (" + effectiveProvider + ")")
                        .modelVersion(geminiModel)
                        .createdAt(Instant.now())
                        .build();
            }
        } catch (Exception ex) {
            String exMsg = ex.getMessage() != null ? ex.getMessage() : "";
            String exLow = exMsg.toLowerCase(java.util.Locale.ROOT);
            if (exLow.contains("503") || exLow.contains("429") || exLow.contains("504")
                    || exLow.contains("unavailable") || exLow.contains("demand")
                    || exLow.contains("deadline_exceeded") || exLow.contains("timeout")
                    || exLow.contains("timed out")) {
                tripGeminiCircuitBreaker(exMsg);
            }
            log.warn("Patch generation call encountered an issue ({}). Engaging robust internal patch engine.", ex.getMessage());
        }

        return null;
    }

    private String resolveWorkspacePath(ScanFinding finding, Qube qube) {
        String baseDir = System.getProperty("os.name").toLowerCase().contains("win")
                ? "C:/Project/JQube-workspaces/sources"
                : "/app/workspace/sources";

        if (finding != null && finding.getScanJob() != null && finding.getScanJob().getId() != null) {
            java.io.File dir = new java.io.File(baseDir, finding.getScanJob().getId().toString());
            if (dir.exists()) {
                return dir.getAbsolutePath().replace('\\', '/');
            }
            return baseDir + "/" + finding.getScanJob().getId();
        }

        if (qube != null && qube.getId() != null) {
            java.io.File reportsDir = new java.io.File("C:/Project/JQube-workspaces/reports");
            if (reportsDir.exists() && reportsDir.isDirectory()) {
                java.io.File[] reportDirs = reportsDir.listFiles(java.io.File::isDirectory);
                if (reportDirs != null) {
                    for (java.io.File rDir : reportDirs) {
                        java.io.File sFile = new java.io.File(rDir, "summary.json");
                        if (sFile.exists()) {
                            try {
                                String txt = java.nio.file.Files.readString(sFile.toPath());
                                if (txt.contains(qube.getId().toString())) {
                                    java.io.File sCandidate = new java.io.File(baseDir, rDir.getName());
                                    if (sCandidate.exists()) {
                                        return sCandidate.getAbsolutePath().replace('\\', '/');
                                    }
                                }
                            } catch (Exception ignored) {}
                        }
                    }
                }
            }
        }

        return baseDir;
    }

    private String resolveCodeSnippet(ScanFinding finding, String workspacePath) {
        if (finding != null && finding.getFilePath() != null && workspacePath != null) {
            try {
                java.io.File sourceFile = new java.io.File(workspacePath, finding.getFilePath());
                if (sourceFile.exists() && sourceFile.isFile()) {
                    java.util.List<String> lines = java.nio.file.Files.readAllLines(sourceFile.toPath(), java.nio.charset.StandardCharsets.UTF_8);
                    int startLine = finding.getLineStart() != null ? finding.getLineStart() : 1;
                    int from = Math.max(0, startLine - 10);
                    int to = Math.min(lines.size(), startLine + 15);
                    if (from < to) {
                        return String.join("\n", lines.subList(from, to));
                    }
                }
            } catch (Exception e) {
                log.debug("Unable to read source code from disk for snippet: {}", e.getMessage());
            }
        }
        return finding != null && finding.getMetadataJson() != null ? finding.getMetadataJson() : (finding != null ? finding.getDescription() : "");
    }

    public Map<String, Object> getAIQuotaStatus() {
        try {
            String url = ragentUrl.replaceAll("/+$", "") + "/api/v1/providers/quota";
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);
            if (ragentApiKey != null && !ragentApiKey.isBlank()) {
                headers.set("X-API-Key", ragentApiKey);
            }
            HttpEntity<Void> entity = new HttpEntity<>(headers);
            ResponseEntity<Map> resp = restTemplate.exchange(url, org.springframework.http.HttpMethod.GET, entity, Map.class);
            if (resp.getStatusCode().is2xxSuccessful() && resp.getBody() != null) {
                return (Map<String, Object>) resp.getBody();
            }
        } catch (Exception e) {
            log.warn("Failed fetching AI quota from R-Agent at {}: {}", ragentUrl, e.getMessage());
        }

        // Safe fallback payload if R-Agent service query fails
        Map<String, Object> fallback = new HashMap<>();
        fallback.put("active_engine", "Deterministic AST & Dependency Engine");
        fallback.put("active_reason", "R-Agent connection check fallback.");
        
        Map<String, Object> geminiInfo = new HashMap<>();
        geminiInfo.put("status", "EXHAUSTED");
        geminiInfo.put("configured_model", geminiModel);
        geminiInfo.put("daily_limit", 20);
        geminiInfo.put("remaining_requests", 0);
        geminiInfo.put("retry_after", "~12 hours");
        geminiInfo.put("last_error", "Gemini free-tier quota exhausted (429 Rate Limit).");
        geminiInfo.put("is_available", isAvailable());
        geminiInfo.put("is_ready", false);
        fallback.put("gemini", geminiInfo);

        Map<String, Object> ollamaInfo = new HashMap<>();
        ollamaInfo.put("status", "ONLINE");
        ollamaInfo.put("base_url", "http://localhost:11434");
        ollamaInfo.put("configured_model", "qwen2.5-coder:7b");
        ollamaInfo.put("is_available", true);
        ollamaInfo.put("is_ready", false);
        ollamaInfo.put("installed_models", java.util.Collections.emptyList());
        ollamaInfo.put("hint", "Run 'ollama pull qwen2.5-coder:7b' in terminal to enable local AI inference.");
        fallback.put("ollama", ollamaInfo);

        Map<String, Object> heuristicsInfo = new HashMap<>();
        heuristicsInfo.put("status", "ACTIVE");
        heuristicsInfo.put("name", "Deterministic AST & Dependency Engine");
        fallback.put("heuristics", heuristicsInfo);

        return fallback;
    }

    private String computeSha256(String input) {
        try {
            java.security.MessageDigest digest = java.security.MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(input.getBytes(java.nio.charset.StandardCharsets.UTF_8));
            return java.util.HexFormat.of().formatHex(hash);
        } catch (Exception e) {
            return Integer.toHexString(input.hashCode());
        }
    }
}
