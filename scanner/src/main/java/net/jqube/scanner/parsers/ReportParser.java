package net.jqube.scanner.parsers;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.scanner.enums.FindingSeverity;
import net.jqube.scanner.exceptions.ReportParsingException;
import net.jqube.scanner.models.gitleaks.GitleaksFinding;
import net.jqube.scanner.models.report.ScanSummaryReport.NormalizedFinding;
import net.jqube.scanner.models.semgrep.SemgrepReport;
import net.jqube.scanner.models.trivy.TrivyReport;
import org.springframework.stereotype.Component;

import java.io.File;
import java.util.*;

@Slf4j
@Component
@RequiredArgsConstructor
public class ReportParser {

    private final ObjectMapper objectMapper;
    private final FindingNormalizer normalizer;

    public List<NormalizedFinding> parseSemgrepReport(File reportFile) {
        validateReportFile(reportFile, "Semgrep");

        try {
            SemgrepReport report = objectMapper.readValue(reportFile, SemgrepReport.class);
            if (report == null) {
                throw new ReportParsingException("Parsed Semgrep report is null");
            }

            List<NormalizedFinding> findings = new ArrayList<>();
            if (report.getResults() != null) {
                for (SemgrepReport.SemgrepResult res : report.getResults()) {
                    String ruleId = res.getCheckId() != null ? res.getCheckId() : "semgrep-unknown";
                    String filePath = normalizer.normalizeFilePath(res.getPath());
                    Integer startLine = res.getStart() != null ? res.getStart().getLine() : 1;
                    Integer endLine = res.getEnd() != null ? res.getEnd().getLine() : startLine;

                    String message = "";
                    String rawSeverity = "HIGH";
                    Map<String, Object> metadata = Collections.emptyMap();
                    String cve = null;
                    String cwe = null;
                    String remediation = null;

                    if (res.getExtra() != null) {
                        message = res.getExtra().getMessage() != null ? res.getExtra().getMessage() : "";
                        rawSeverity = res.getExtra().getSeverity() != null ? res.getExtra().getSeverity() : "HIGH";
                        if (res.getExtra().getMetadata() != null) {
                            metadata = res.getExtra().getMetadata();
                            Object cveObj = metadata.get("cve");
                            if (cveObj instanceof String) {
                                cve = (String) cveObj;
                            } else if (cveObj instanceof List<?> list && !list.isEmpty()) {
                                cve = String.valueOf(list.get(0));
                            }

                            Object cweObj = metadata.get("cwe");
                            if (cweObj instanceof String) {
                                cwe = (String) cweObj;
                            } else if (cweObj instanceof List<?> list && !list.isEmpty()) {
                                cwe = String.valueOf(list.get(0));
                            }

                            Object fixObj = metadata.get("fix");
                            if (fixObj instanceof String) {
                                remediation = (String) fixObj;
                            } else {
                                Object shortlink = metadata.get("shortlink");
                                if (shortlink instanceof String) {
                                    remediation = "Reference: " + shortlink;
                                }
                            }
                        }
                    }

                    FindingSeverity severity = normalizer.normalizeSeverity(rawSeverity);
                    String fingerprint = normalizer.computeFingerprint("SEMGREP", ruleId, filePath, startLine, cve);

                    findings.add(NormalizedFinding.builder()
                            .scanner("SEMGREP")
                            .ruleId(ruleId)
                            .title(ruleId)
                            .description(message)
                            .severity(severity.name())
                            .filePath(filePath)
                            .lineStart(startLine)
                            .lineEnd(endLine)
                            .cve(cve)
                            .cwe(cwe)
                            .cvssScore(null)
                            .remediation(remediation)
                            .fingerprint(fingerprint)
                            .metadataJson(normalizer.serializeMetadata(metadata))
                            .build());
                }
            }

            return findings;
        } catch (Exception e) {
            if (e instanceof ReportParsingException) throw (ReportParsingException) e;
            throw new ReportParsingException("Failed to parse Semgrep report: " + e.getMessage(), e);
        }
    }

    public List<NormalizedFinding> parseGitleaksReport(File reportFile) {
        validateReportFile(reportFile, "Gitleaks");

        try {
            List<GitleaksFinding> rawFindings = objectMapper.readValue(reportFile, new TypeReference<List<GitleaksFinding>>() {});
            if (rawFindings == null) {
                return Collections.emptyList();
            }

            List<NormalizedFinding> findings = new ArrayList<>();
            for (GitleaksFinding gf : rawFindings) {
                String ruleId = gf.getRuleId() != null ? gf.getRuleId() : "secret-detected";
                String filePath = normalizer.normalizeFilePath(gf.getFile());
                Integer startLine = gf.getStartLine() != null ? gf.getStartLine() : 1;
                Integer endLine = gf.getEndLine() != null ? gf.getEndLine() : startLine;
                String desc = gf.getDescription() != null ? gf.getDescription() : "Hardcoded secret detected";

                // Redact secret info in findings
                Map<String, Object> meta = new HashMap<>();
                if (gf.getFingerprint() != null) meta.put("gitleaksFingerprint", gf.getFingerprint());
                if (gf.getCommit() != null) meta.put("commit", gf.getCommit());
                if (gf.getTags() != null) meta.put("tags", gf.getTags());

                String fingerprint = normalizer.computeFingerprint("GITLEAKS", ruleId, filePath, startLine, null);

                findings.add(NormalizedFinding.builder()
                        .scanner("GITLEAKS")
                        .ruleId(ruleId)
                        .title("Secret Detected: " + ruleId)
                        .description(normalizer.redactSecret(desc))
                        .severity(FindingSeverity.HIGH.name())
                        .filePath(filePath)
                        .lineStart(startLine)
                        .lineEnd(endLine)
                        .cve(null)
                        .cwe("CWE-798")
                        .cvssScore(null)
                        .remediation("Revoke and rotate the exposed secret immediately. Remove secret from git history.")
                        .fingerprint(fingerprint)
                        .metadataJson(normalizer.serializeMetadata(meta))
                        .build());
            }

            return findings;
        } catch (Exception e) {
            if (e instanceof ReportParsingException) throw (ReportParsingException) e;
            throw new ReportParsingException("Failed to parse Gitleaks report: " + e.getMessage(), e);
        }
    }

    public List<NormalizedFinding> parseTrivyReport(File reportFile) {
        validateReportFile(reportFile, "Trivy");

        try {
            TrivyReport report = objectMapper.readValue(reportFile, TrivyReport.class);
            if (report == null) {
                throw new ReportParsingException("Parsed Trivy report is null");
            }

            List<NormalizedFinding> findings = new ArrayList<>();
            if (report.getResults() != null) {
                for (TrivyReport.TrivyResult tr : report.getResults()) {
                    String target = normalizer.normalizeFilePath(tr.getTarget());

                    // Vulnerabilities
                    if (tr.getVulnerabilities() != null) {
                        for (TrivyReport.TrivyVulnerability v : tr.getVulnerabilities()) {
                            String ruleId = v.getVulnerabilityId() != null ? v.getVulnerabilityId() : "trivy-vuln";
                            String title = v.getTitle() != null ? v.getTitle() : (v.getPkgName() + " vulnerability");
                            String desc = v.getDescription() != null ? v.getDescription() : "";
                            FindingSeverity severity = normalizer.normalizeSeverity(v.getSeverity());

                            Map<String, Object> meta = new HashMap<>();
                            if (v.getPrimaryUrl() != null) meta.put("primaryUrl", v.getPrimaryUrl());
                            if (v.getPkgName() != null) meta.put("package", v.getPkgName());

                            String cwe = null;
                            if (v.getCweIds() != null && !v.getCweIds().isEmpty()) {
                                cwe = v.getCweIds().get(0);
                            }

                            Double cvssScore = null;
                            if (v.getCvss() != null && !v.getCvss().isEmpty()) {
                                Object nvd = v.getCvss().get("nvd");
                                if (nvd instanceof Map<?, ?> nvdMap) {
                                    Object score = nvdMap.get("V3Score");
                                    if (score instanceof Number num) {
                                        cvssScore = num.doubleValue();
                                    }
                                }
                            }

                            String fingerprint = normalizer.computeFingerprint("TRIVY", ruleId, target, 1, v.getVulnerabilityId());

                            findings.add(NormalizedFinding.builder()
                                    .scanner("TRIVY")
                                    .ruleId(ruleId)
                                    .title(title)
                                    .description(desc)
                                    .severity(severity.name())
                                    .filePath(target)
                                    .lineStart(1)
                                    .lineEnd(1)
                                    .cve(v.getVulnerabilityId())
                                    .cwe(cwe)
                                    .cvssScore(cvssScore)
                                    .remediation(v.getResolution())
                                    .packageName(v.getPkgName())
                                    .installedVersion(v.getInstalledVersion())
                                    .fixedVersion(v.getFixedVersion())
                                    .fingerprint(fingerprint)
                                    .metadataJson(normalizer.serializeMetadata(meta))
                                    .build());
                        }
                    }

                    // Misconfigurations
                    if (tr.getMisconfigurations() != null) {
                        for (TrivyReport.TrivyMisconfiguration m : tr.getMisconfigurations()) {
                            String ruleId = m.getId() != null ? m.getId() : "misconfiguration";
                            String title = m.getTitle() != null ? m.getTitle() : "Misconfiguration detected";
                            String desc = m.getDescription() != null ? m.getDescription() : m.getMessage();
                            FindingSeverity severity = normalizer.normalizeSeverity(m.getSeverity());

                            int startLine = 1;
                            int endLine = 1;
                            if (m.getCauseMetadata() != null) {
                                if (m.getCauseMetadata().getStartLine() != null) startLine = m.getCauseMetadata().getStartLine();
                                if (m.getCauseMetadata().getEndLine() != null) endLine = m.getCauseMetadata().getEndLine();
                            }

                            Map<String, Object> meta = new HashMap<>();
                            if (m.getResolution() != null) meta.put("resolution", m.getResolution());
                            if (m.getPrimaryUrl() != null) meta.put("primaryUrl", m.getPrimaryUrl());

                            String fingerprint = normalizer.computeFingerprint("TRIVY", ruleId, target, startLine, null);

                            findings.add(NormalizedFinding.builder()
                                    .scanner("TRIVY")
                                    .ruleId(ruleId)
                                    .title(title)
                                    .description(desc)
                                    .severity(severity.name())
                                    .filePath(target)
                                    .lineStart(startLine)
                                    .lineEnd(endLine)
                                    .cve(null)
                                    .cwe(null)
                                    .cvssScore(null)
                                    .remediation(m.getResolution())
                                    .fingerprint(fingerprint)
                                    .metadataJson(normalizer.serializeMetadata(meta))
                                    .build());
                        }
                    }
                }
            }

            return findings;
        } catch (Exception e) {
            if (e instanceof ReportParsingException) throw (ReportParsingException) e;
            throw new ReportParsingException("Failed to parse Trivy report: " + e.getMessage(), e);
        }
    }

    private void validateReportFile(File file, String toolName) {
        if (file == null || !file.exists()) {
            throw new ReportParsingException(toolName + " report file not found or was not created");
        }
        if (!file.isFile()) {
            throw new ReportParsingException(toolName + " report path is not a file");
        }
        if (file.length() == 0) {
            throw new ReportParsingException(toolName + " report file is empty (0 bytes)");
        }
    }
}
