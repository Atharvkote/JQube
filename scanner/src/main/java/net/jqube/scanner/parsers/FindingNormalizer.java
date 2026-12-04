package net.jqube.scanner.parsers;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.scanner.enums.FindingSeverity;
import net.jqube.scanner.models.report.ScanSummaryReport.NormalizedFinding;
import org.apache.commons.codec.digest.DigestUtils;
import org.springframework.stereotype.Component;

import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.*;
import java.util.regex.Pattern;

@Slf4j
@Component
@RequiredArgsConstructor
public class FindingNormalizer {

    private final ObjectMapper objectMapper;

    private static final Pattern SECRET_MASK_PATTERN = Pattern.compile(
            "(?i)(bearer\\s+[a-zA-Z0-9_\\-\\.~+/]+=*|ghp_[a-zA-Z0-9]{36}|glpat-[a-zA-Z0-9\\-_]{20}|AKIA[0-9A-Z]{16})"
    );
    private static final Pattern SOURCES_PREFIX_PATTERN = Pattern.compile("^.*?/sources/[a-f0-9\\-]+/(.+)$", Pattern.CASE_INSENSITIVE);

    public String computeFingerprint(String scanner, String ruleId, String filePath, Integer lineStart, String cve) {
        String cleanScanner = scanner != null ? scanner.trim().toUpperCase() : "UNKNOWN";
        String cleanRuleId = ruleId != null ? ruleId.trim() : "UNKNOWN";
        String cleanPath = normalizeFilePath(filePath);
        String cleanLine = lineStart != null ? lineStart.toString() : "0";
        String cleanCve = cve != null ? cve.trim() : "";

        String raw = cleanScanner + ":" + cleanRuleId + ":" + cleanPath + ":" + cleanLine + ":" + cleanCve;
        return DigestUtils.sha256Hex(raw);
    }

    public String normalizeFilePath(String rawPath) {
        if (rawPath == null || rawPath.isBlank()) {
            return "unknown";
        }
        String p = rawPath.replace('\\', '/').trim();
        var matcher = SOURCES_PREFIX_PATTERN.matcher(p);
        if (matcher.matches()) {
            p = matcher.group(1);
        }
        // Remove container mount prefix /src/ if present
        if (p.startsWith("/src/")) {
            p = p.substring(5);
        } else if (p.equals("/src")) {
            p = "";
        } else if (p.startsWith("./")) {
            p = p.substring(2);
        } else if (p.startsWith("/")) {
            p = p.substring(1);
        }
        return p;
    }

    public FindingSeverity normalizeSeverity(String rawSeverity) {
        if (rawSeverity == null || rawSeverity.isBlank()) {
            return FindingSeverity.INFO;
        }

        String upper = rawSeverity.trim().toUpperCase();
        return switch (upper) {
            case "CRITICAL" -> FindingSeverity.CRITICAL;
            case "HIGH", "ERROR" -> FindingSeverity.HIGH;
            case "MEDIUM", "WARN", "WARNING", "MODERATE" -> FindingSeverity.MEDIUM;
            case "LOW" -> FindingSeverity.LOW;
            case "INFO", "INFORMATIONAL", "NOTE", "UNKNOWN" -> FindingSeverity.INFO;
            default -> FindingSeverity.INFO;
        };
    }

    public String redactSecret(String text) {
        if (text == null) {
            return null;
        }
        return SECRET_MASK_PATTERN.matcher(text).replaceAll("***REDACTED_SECRET***");
    }

    public List<NormalizedFinding> deduplicateFindings(List<NormalizedFinding> findings) {
        if (findings == null || findings.isEmpty()) {
            return Collections.emptyList();
        }

        Map<String, NormalizedFinding> uniqueMap = new LinkedHashMap<>();
        for (NormalizedFinding finding : findings) {
            String fp = finding.fingerprint();
            if (fp == null || fp.isBlank()) {
                fp = computeFingerprint(finding.scanner(), finding.ruleId(), finding.filePath(), finding.lineStart(), finding.cve());
            }
            if (!uniqueMap.containsKey(fp)) {
                uniqueMap.put(fp, finding);
            }
        }
        return new ArrayList<>(uniqueMap.values());
    }

    public String serializeMetadata(Map<String, Object> metadata) {
        if (metadata == null || metadata.isEmpty()) {
            return "{}";
        }
        try {
            return objectMapper.writeValueAsString(metadata);
        } catch (Exception e) {
            return "{}";
        }
    }
}
