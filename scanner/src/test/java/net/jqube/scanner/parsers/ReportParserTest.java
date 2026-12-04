package net.jqube.scanner.parsers;

import com.fasterxml.jackson.databind.ObjectMapper;
import net.jqube.scanner.exceptions.ReportParsingException;
import net.jqube.scanner.models.report.ScanSummaryReport.NormalizedFinding;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class ReportParserTest {

    private ReportParser parser;

    @TempDir
    Path tempDir;

    @BeforeEach
    void setUp() {
        ObjectMapper objectMapper = new ObjectMapper();
        FindingNormalizer normalizer = new FindingNormalizer(objectMapper);
        parser = new ReportParser(objectMapper, normalizer);
    }

    @Test
    void testParseSemgrepReport() {
        File fixture = new File("src/test/resources/fixtures/semgrep-report.json");
        assertTrue(fixture.exists(), "Fixture file must exist");

        List<NormalizedFinding> findings = parser.parseSemgrepReport(fixture);
        assertNotNull(findings);
        assertEquals(2, findings.size());

        NormalizedFinding f1 = findings.get(0);
        assertEquals("SEMGREP", f1.scanner());
        assertEquals("java.lang.security.audit.sqli.jdbc-sqli", f1.ruleId());
        assertEquals("HIGH", f1.severity());
        assertEquals("src/main/java/net/jqube/server/UserRepository.java", f1.filePath());
        assertEquals(42, f1.lineStart());

        NormalizedFinding f2 = findings.get(1);
        assertEquals("java.lang.security.crypto.weak-hash", f2.ruleId());
        assertEquals("MEDIUM", f2.severity());
    }

    @Test
    void testParseGitleaksReport() {
        File fixture = new File("src/test/resources/fixtures/gitleaks-report.json");
        assertTrue(fixture.exists(), "Fixture file must exist");

        List<NormalizedFinding> findings = parser.parseGitleaksReport(fixture);
        assertNotNull(findings);
        assertEquals(1, findings.size());

        NormalizedFinding f = findings.get(0);
        assertEquals("GITLEAKS", f.scanner());
        assertEquals("aws-access-key-id", f.ruleId());
        assertEquals("HIGH", f.severity());
        assertEquals("src/main/resources/application.properties", f.filePath());
        assertEquals(15, f.lineStart());
        assertFalse(f.description().contains("AKIAIOSFODNN7EXAMPLE"));
    }

    @Test
    void testParseTrivyReport() {
        File fixture = new File("src/test/resources/fixtures/trivy-report.json");
        assertTrue(fixture.exists(), "Fixture file must exist");

        List<NormalizedFinding> findings = parser.parseTrivyReport(fixture);
        assertNotNull(findings);
        assertEquals(2, findings.size()); // 1 vuln + 1 misconfig

        NormalizedFinding vuln = findings.stream()
                .filter(f -> "CVE-2022-42003".equals(f.cve()))
                .findFirst().orElseThrow();
        assertEquals("TRIVY", vuln.scanner());
        assertEquals("CRITICAL", vuln.severity());
        assertEquals("pom.xml", vuln.filePath());
        assertEquals("com.fasterxml.jackson.core:jackson-databind", vuln.packageName());
        assertEquals("2.13.0", vuln.installedVersion());
        assertEquals("2.13.4.1", vuln.fixedVersion());

        NormalizedFinding misconfig = findings.stream()
                .filter(f -> "KSV001".equals(f.ruleId()))
                .findFirst().orElseThrow();
        assertEquals("TRIVY", misconfig.scanner());
        assertEquals("MEDIUM", misconfig.severity());
    }

    @Test
    void testParseSemgrepReportWithStringLinesAndArrayCwe() throws IOException {
        Path reportPath = tempDir.resolve("semgrep-cli-1.80.json");
        Files.writeString(reportPath, """
                {
                  "results": [
                    {
                      "check_id": "html.security.audit.missing-integrity.missing-integrity",
                      "path": "/src/client/index.html",
                      "start": { "line": 12, "col": 5, "offset": 382 },
                      "end": { "line": 12, "col": 73, "offset": 450 },
                      "extra": {
                        "message": "Missing SRI attribute",
                        "severity": "WARNING",
                        "lines": "    <script src=\\"https://checkout.razorpay.com/v1/checkout.js\\"></script>",
                        "metadata": {
                          "cwe": ["CWE-353: Missing Support for Integrity Check"],
                          "shortlink": "https://sg.run/krXA"
                        }
                      }
                    }
                  ],
                  "errors": [],
                  "version": "1.80.0"
                }
                """);

        List<NormalizedFinding> findings = parser.parseSemgrepReport(reportPath.toFile());
        assertEquals(1, findings.size());
        NormalizedFinding f = findings.get(0);
        assertEquals("SEMGREP", f.scanner());
        assertEquals("client/index.html", f.filePath());
        assertEquals("MEDIUM", f.severity());
        assertEquals("CWE-353: Missing Support for Integrity Check", f.cwe());
        assertEquals("Reference: https://sg.run/krXA", f.remediation());
    }

    @Test
    void testParseMissingReportThrowsException() {
        File nonExistent = new File(tempDir.toFile(), "missing.json");
        assertThrows(ReportParsingException.class, () -> parser.parseSemgrepReport(nonExistent));
    }

    @Test
    void testParseEmptyReportThrowsException() throws IOException {
        Path emptyFile = Files.createFile(tempDir.resolve("empty.json"));
        assertThrows(ReportParsingException.class, () -> parser.parseSemgrepReport(emptyFile.toFile()));
    }

    @Test
    void testParseMalformedJsonThrowsException() throws IOException {
        Path malformed = Files.writeString(tempDir.resolve("malformed.json"), "{ invalid json ");
        assertThrows(ReportParsingException.class, () -> parser.parseSemgrepReport(malformed.toFile()));
    }
}
