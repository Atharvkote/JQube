package net.jqube.server.services.remediation.impls;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.dtos.remediation.BaselineComparisonResult;
import net.jqube.server.dtos.responses.ScanFindingResponseDTO;
import net.jqube.server.enums.FindingSeverity;
import net.jqube.server.enums.FindingStatus;
import net.jqube.server.models.remediation.VerificationBaseline;
import net.jqube.server.models.scans.ScanFinding;
import net.jqube.server.repositories.VerificationBaselineRepository;
import net.jqube.server.services.remediation.VerificationBaselineService;
import net.jqube.server.services.remediation.utils.EvidenceChecksumUtil;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class VerificationBaselineServiceImpl implements VerificationBaselineService {

    private final VerificationBaselineRepository baselineRepository;
    private final ObjectMapper objectMapper;

    @Override
    @Transactional
    public VerificationBaseline captureBaseline(UUID qubeId, String branch, String commitSha, UUID scanJobId, List<ScanFinding> findings) {
        log.info("Capturing verification baseline for qubeId={} branch={} commit={} ({} findings)",
                qubeId, branch, commitSha, findings != null ? findings.size() : 0);

        List<ScanFinding> safeFindings = findings != null ? findings : List.of();
        List<String> fingerprints = safeFindings.stream()
                .map(ScanFinding::getFingerprint)
                .filter(Objects::nonNull)
                .sorted()
                .toList();

        String baselineFingerprint = EvidenceChecksumUtil.computePatchHash(String.join(";", fingerprints));

        String findingsJson = "[]";
        try {
            List<Map<String, Object>> summary = safeFindings.stream().map(f -> {
                Map<String, Object> map = new HashMap<>();
                map.put("id", f.getId() != null ? f.getId().toString() : "");
                map.put("fingerprint", f.getFingerprint());
                map.put("ruleId", f.getRuleId());
                map.put("filePath", f.getFilePath());
                map.put("severity", f.getSeverity() != null ? f.getSeverity().name() : "MEDIUM");
                map.put("cwe", f.getCwe());
                map.put("title", f.getTitle());
                map.put("status", f.getStatus() != null ? f.getStatus().name() : "OPEN");
                return map;
            }).toList();
            findingsJson = objectMapper.writeValueAsString(summary);
        } catch (Exception e) {
            log.warn("Failed to serialize baseline findings to JSON: {}", e.getMessage());
        }

        VerificationBaseline baseline = VerificationBaseline.builder()
                .qubeId(qubeId)
                .branch(branch)
                .commitSha(commitSha)
                .totalFindings(safeFindings.size())
                .baselineFingerprint(baselineFingerprint)
                .findingsJson(findingsJson)
                .createdAt(Instant.now())
                .build();

        return baselineRepository.save(baseline);
    }

    @Override
    @Transactional(readOnly = true)
    public BaselineComparisonResult compareWithBaseline(UUID qubeId, String branch, String currentCommitSha, List<ScanFinding> currentFindings) {
        List<ScanFinding> current = currentFindings != null ? currentFindings : List.of();
        Optional<VerificationBaseline> baselineOpt = baselineRepository.findFirstByQubeIdAndBranchOrderByCreatedAtDesc(qubeId, branch);

        if (baselineOpt.isEmpty()) {
            List<ScanFindingResponseDTO> dtos = current.stream().map(this::mapFindingToDTO).toList();
            return BaselineComparisonResult.builder()
                    .totalBaselineFindings(0)
                    .totalCurrentFindings(current.size())
                    .baselineCommitSha("NONE")
                    .currentCommitSha(currentCommitSha)
                    .baselineFingerprint("NONE")
                    .existingFindings(List.of())
                    .newFindings(dtos)
                    .resolvedFindings(List.of())
                    .reintroducedFindings(List.of())
                    .severityChangedFindings(List.of())
                    .acceptedRiskFindings(dtos.stream().filter(f -> f.status() == FindingStatus.ACCEPTED_RISK || f.status() == FindingStatus.FALSE_POSITIVE).toList())
                    .build();
        }

        VerificationBaseline baseline = baselineOpt.get();
        List<Map<String, Object>> baselineFindings = new ArrayList<>();
        try {
            if (baseline.getFindingsJson() != null && !baseline.getFindingsJson().isBlank()) {
                baselineFindings = objectMapper.readValue(baseline.getFindingsJson(), new TypeReference<>() {});
            }
        } catch (Exception e) {
            log.warn("Failed to parse baseline findings JSON: {}", e.getMessage());
        }

        Map<String, Map<String, Object>> baselineByFingerprint = new HashMap<>();
        Map<String, Map<String, Object>> baselineByLocation = new HashMap<>();

        for (Map<String, Object> bf : baselineFindings) {
            String fp = (String) bf.get("fingerprint");
            if (fp != null) baselineByFingerprint.put(fp, bf);
            String locKey = bf.get("ruleId") + "::" + bf.get("filePath");
            baselineByLocation.put(locKey, bf);
        }

        Set<String> matchedBaselineFingerprints = new HashSet<>();
        List<ScanFindingResponseDTO> existingFindings = new ArrayList<>();
        List<ScanFindingResponseDTO> newFindings = new ArrayList<>();
        List<ScanFindingResponseDTO> severityChangedFindings = new ArrayList<>();
        List<ScanFindingResponseDTO> acceptedRiskFindings = new ArrayList<>();
        List<ScanFindingResponseDTO> reintroducedFindings = new ArrayList<>();

        for (ScanFinding cf : current) {
            ScanFindingResponseDTO dto = mapFindingToDTO(cf);
            if (cf.getStatus() == FindingStatus.ACCEPTED_RISK || cf.getStatus() == FindingStatus.FALSE_POSITIVE) {
                acceptedRiskFindings.add(dto);
            }

            Map<String, Object> matchedBaseline = baselineByFingerprint.get(cf.getFingerprint());
            if (matchedBaseline == null) {
                String locKey = cf.getRuleId() + "::" + cf.getFilePath();
                matchedBaseline = baselineByLocation.get(locKey);
            }

            if (matchedBaseline != null) {
                String fp = (String) matchedBaseline.get("fingerprint");
                if (fp != null) matchedBaselineFingerprints.add(fp);

                String baselineSev = (String) matchedBaseline.get("severity");
                String currentSev = cf.getSeverity() != null ? cf.getSeverity().name() : "MEDIUM";
                if (!currentSev.equalsIgnoreCase(baselineSev)) {
                    severityChangedFindings.add(dto);
                } else {
                    existingFindings.add(dto);
                }
            } else {
                newFindings.add(dto);
            }
        }

        // Findings in baseline that are no longer reported
        List<ScanFindingResponseDTO> resolvedFindings = new ArrayList<>();
        for (Map<String, Object> bf : baselineFindings) {
            String fp = (String) bf.get("fingerprint");
            if (fp != null && !matchedBaselineFingerprints.contains(fp)) {
                resolvedFindings.add(new ScanFindingResponseDTO(
                        null,
                        null,
                        qubeId,
                        "Qube",
                        "SCANNER",
                        (String) bf.get("ruleId"),
                        (String) bf.get("title"),
                        "Finding resolved post-remediation",
                        bf.get("severity") != null ? FindingSeverity.valueOf((String) bf.get("severity")) : FindingSeverity.MEDIUM,
                        (String) bf.get("filePath"),
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        fp,
                        null,
                        FindingStatus.RESOLVED,
                        Instant.now(),
                        (String) bf.get("cwe"),
                        null,
                        null
                ));
            }
        }

        return BaselineComparisonResult.builder()
                .totalBaselineFindings(baseline.getTotalFindings())
                .totalCurrentFindings(current.size())
                .baselineCommitSha(baseline.getCommitSha())
                .currentCommitSha(currentCommitSha)
                .baselineFingerprint(baseline.getBaselineFingerprint())
                .resolvedFindings(resolvedFindings)
                .newFindings(newFindings)
                .existingFindings(existingFindings)
                .reintroducedFindings(reintroducedFindings)
                .severityChangedFindings(severityChangedFindings)
                .acceptedRiskFindings(acceptedRiskFindings)
                .build();
    }

    private ScanFindingResponseDTO mapFindingToDTO(ScanFinding f) {
        return new ScanFindingResponseDTO(
                f.getId(),
                f.getScanJob() != null ? f.getScanJob().getId() : null,
                f.getQubeId(),
                "Qube",
                f.getToolName(),
                f.getRuleId(),
                f.getTitle(),
                f.getDescription(),
                f.getSeverity(),
                f.getFilePath(),
                f.getLineStart(),
                f.getLineEnd(),
                f.getCve(),
                f.getPackageName(),
                f.getInstalledVersion(),
                f.getFixedVersion(),
                f.getFingerprint(),
                f.getMetadataJson(),
                f.getStatus(),
                f.getCreatedAt(),
                f.getCwe(),
                f.getCvssScore(),
                f.getRemediation()
        );
    }
}
