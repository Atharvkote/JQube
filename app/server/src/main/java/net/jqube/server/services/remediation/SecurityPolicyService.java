package net.jqube.server.services.remediation;

import net.jqube.server.dtos.remediation.SecurityPolicyDTO;
import net.jqube.server.models.remediation.SecurityPolicy;

import java.util.List;
import java.util.UUID;

public interface SecurityPolicyService {
    SecurityPolicyDTO createPolicy(SecurityPolicyDTO dto, String username);
    SecurityPolicyDTO updatePolicy(UUID policyId, SecurityPolicyDTO dto, String username);
    SecurityPolicyDTO getPolicy(UUID policyId);
    SecurityPolicyDTO getEffectivePolicyForQube(UUID qubeId);
    List<SecurityPolicyDTO> getPoliciesForQube(UUID qubeId);
    void deletePolicy(UUID policyId, String username);
}
