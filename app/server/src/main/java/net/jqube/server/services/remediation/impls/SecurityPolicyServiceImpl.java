package net.jqube.server.services.remediation.impls;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.dtos.remediation.SecurityPolicyDTO;
import net.jqube.server.models.remediation.SecurityPolicy;
import net.jqube.server.models.remediation.VerificationAuditEvent;
import net.jqube.server.repositories.SecurityPolicyRepository;
import net.jqube.server.repositories.VerificationAuditEventRepository;
import net.jqube.server.services.remediation.SecurityPolicyService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class SecurityPolicyServiceImpl implements SecurityPolicyService {

    private final SecurityPolicyRepository policyRepository;
    private final VerificationAuditEventRepository auditEventRepository;

    @Override
    @Transactional
    public SecurityPolicyDTO createPolicy(SecurityPolicyDTO dto, String username) {
        log.info("Creating security policy '{}' by user {}", dto.policyName(), username);
        SecurityPolicy policy = SecurityPolicy.builder()
                .qubeId(dto.qubeId())
                .policyName(dto.policyName())
                .policyVersion(dto.policyVersion() != null ? dto.policyVersion() : "1.0.0")
                .minSeverityGate(dto.minSeverityGate() != null ? dto.minSeverityGate() : "HIGH")
                .requireBuild(dto.requireBuild())
                .requireUnitTests(dto.requireUnitTests())
                .requireRescan(dto.requireRescan())
                .requireHumanReview(dto.requireHumanReview())
                .evidenceExpiryDays(dto.evidenceExpiryDays() > 0 ? dto.evidenceExpiryDays() : 30)
                .allowMissingBuild(dto.allowMissingBuild())
                .allowMissingTests(dto.allowMissingTests())
                .active(dto.active())
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();

        SecurityPolicy saved = policyRepository.save(policy);

        if (saved.getQubeId() != null) {
            auditEventRepository.save(VerificationAuditEvent.builder()
                    .qubeId(saved.getQubeId())
                    .targetType("POLICY")
                    .targetId(saved.getId())
                    .action("POLICY_CREATED")
                    .actorUsername(username)
                    .newState(saved.getPolicyName())
                    .detailsJson(String.format("{\"policyVersion\":\"%s\",\"minSeverity\":\"%s\"}",
                            saved.getPolicyVersion(), saved.getMinSeverityGate()))
                    .build());
        }

        return mapToDTO(saved);
    }

    @Override
    @Transactional
    public SecurityPolicyDTO updatePolicy(UUID policyId, SecurityPolicyDTO dto, String username) {
        SecurityPolicy policy = policyRepository.findById(policyId)
                .orElseThrow(() -> new IllegalArgumentException("Security policy not found: " + policyId));

        policy.setPolicyName(dto.policyName());
        policy.setMinSeverityGate(dto.minSeverityGate());
        policy.setRequireBuild(dto.requireBuild());
        policy.setRequireUnitTests(dto.requireUnitTests());
        policy.setRequireRescan(dto.requireRescan());
        policy.setRequireHumanReview(dto.requireHumanReview());
        policy.setEvidenceExpiryDays(dto.evidenceExpiryDays());
        policy.setAllowMissingBuild(dto.allowMissingBuild());
        policy.setAllowMissingTests(dto.allowMissingTests());
        policy.setActive(dto.active());
        policy.setUpdatedAt(Instant.now());

        SecurityPolicy saved = policyRepository.save(policy);
        return mapToDTO(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public SecurityPolicyDTO getPolicy(UUID policyId) {
        return policyRepository.findById(policyId)
                .map(this::mapToDTO)
                .orElseThrow(() -> new IllegalArgumentException("Security policy not found: " + policyId));
    }

    @Override
    @Transactional(readOnly = true)
    public SecurityPolicyDTO getEffectivePolicyForQube(UUID qubeId) {
        if (qubeId != null) {
            var qubePolicy = policyRepository.findFirstByQubeIdAndActiveTrue(qubeId);
            if (qubePolicy.isPresent()) return mapToDTO(qubePolicy.get());
        }
        var globalPolicy = policyRepository.findFirstByQubeIdIsNullAndActiveTrue();
        if (globalPolicy.isPresent()) return mapToDTO(globalPolicy.get());

        // Default built-in fallback policy
        return SecurityPolicyDTO.builder()
                .policyName("Default Global Policy")
                .policyVersion("1.0.0")
                .minSeverityGate("HIGH")
                .requireBuild(true)
                .requireUnitTests(true)
                .requireRescan(true)
                .requireHumanReview(true)
                .evidenceExpiryDays(30)
                .allowMissingBuild(false)
                .allowMissingTests(false)
                .active(true)
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    public List<SecurityPolicyDTO> getPoliciesForQube(UUID qubeId) {
        return policyRepository.findByQubeId(qubeId).stream().map(this::mapToDTO).toList();
    }

    @Override
    @Transactional
    public void deletePolicy(UUID policyId, String username) {
        policyRepository.deleteById(policyId);
    }

    private SecurityPolicyDTO mapToDTO(SecurityPolicy p) {
        return SecurityPolicyDTO.builder()
                .id(p.getId())
                .qubeId(p.getQubeId())
                .policyName(p.getPolicyName())
                .policyVersion(p.getPolicyVersion())
                .minSeverityGate(p.getMinSeverityGate())
                .requireBuild(p.getRequireBuild())
                .requireUnitTests(p.getRequireUnitTests())
                .requireRescan(p.getRequireRescan())
                .requireHumanReview(p.getRequireHumanReview())
                .evidenceExpiryDays(p.getEvidenceExpiryDays())
                .allowMissingBuild(p.getAllowMissingBuild())
                .allowMissingTests(p.getAllowMissingTests())
                .active(p.getActive())
                .createdAt(p.getCreatedAt())
                .updatedAt(p.getUpdatedAt())
                .build();
    }
}
