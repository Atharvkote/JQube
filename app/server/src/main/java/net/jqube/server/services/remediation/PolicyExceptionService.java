package net.jqube.server.services.remediation;

import net.jqube.server.dtos.remediation.PolicyExceptionDTO;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface PolicyExceptionService {
    PolicyExceptionDTO createException(UUID qubeId, UUID findingId, String exceptionType, String reason, String justification, Instant expiresAt, String username);
    PolicyExceptionDTO revokeException(UUID exceptionId, String username);
    List<PolicyExceptionDTO> getExceptionsForQube(UUID qubeId);
    List<PolicyExceptionDTO> getExceptionsForFinding(UUID findingId);
    int evaluateExpiredExceptions();
}
