package net.jqube.server.services.remediation;

import net.jqube.server.dtos.remediation.PolicyExceptionDTO;
import net.jqube.server.dtos.remediation.SecurityPolicyDTO;
import net.jqube.server.enums.FindingSeverity;
import net.jqube.server.enums.FindingStatus;
import net.jqube.server.models.auth.Role;
import net.jqube.server.models.auth.User;
import net.jqube.server.models.remediation.PolicyException;
import net.jqube.server.models.remediation.SecurityPolicy;
import net.jqube.server.models.remediation.VerificationAuditEvent;
import net.jqube.server.models.scans.ScanFinding;
import net.jqube.server.repositories.*;
import net.jqube.server.services.remediation.impls.PolicyExceptionServiceImpl;
import net.jqube.server.services.remediation.impls.SecurityPolicyServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SecurityPolicyAndExceptionServiceTest {

    @Mock
    private SecurityPolicyRepository policyRepository;

    @Mock
    private PolicyExceptionRepository exceptionRepository;

    @Mock
    private ScanFindingRepository findingRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private VerificationAuditEventRepository auditEventRepository;

    private SecurityPolicyService policyService;
    private PolicyExceptionService exceptionService;

    private UUID qubeId;
    private UUID findingId;
    private User testUser;
    private ScanFinding testFinding;

    @BeforeEach
    void setUp() {
        policyService = new SecurityPolicyServiceImpl(policyRepository, auditEventRepository);
        exceptionService = new PolicyExceptionServiceImpl(exceptionRepository, findingRepository, userRepository, auditEventRepository);

        qubeId = UUID.randomUUID();
        findingId = UUID.randomUUID();
        testUser = User.builder()
                .id(UUID.randomUUID())
                .username("secops_lead")
                .build();

        testFinding = ScanFinding.builder()
                .id(findingId)
                .qubeId(qubeId)
                .ruleId("test.rule")
                .title("Test Finding")
                .severity(FindingSeverity.HIGH)
                .status(FindingStatus.OPEN)
                .fingerprint("fp-1234")
                .build();
    }

    @Test
    @DisplayName("Create Security Policy saves policy and emits audit event")
    void testCreateSecurityPolicy() {
        SecurityPolicyDTO dto = SecurityPolicyDTO.builder()
                .qubeId(qubeId)
                .policyName("Strict Enterprise Gate")
                .minSeverityGate("MEDIUM")
                .requireBuild(true)
                .requireUnitTests(true)
                .requireRescan(true)
                .requireHumanReview(true)
                .evidenceExpiryDays(14)
                .allowMissingBuild(false)
                .allowMissingTests(false)
                .active(true)
                .build();

        when(policyRepository.save(any(SecurityPolicy.class))).thenAnswer(inv -> {
            SecurityPolicy p = inv.getArgument(0);
            p.setId(UUID.randomUUID());
            return p;
        });

        SecurityPolicyDTO created = policyService.createPolicy(dto, "secops_lead");

        assertNotNull(created);
        assertEquals("Strict Enterprise Gate", created.policyName());
        assertEquals("MEDIUM", created.minSeverityGate());
        assertEquals(14, created.evidenceExpiryDays());
        verify(policyRepository, times(1)).save(any(SecurityPolicy.class));
        verify(auditEventRepository, times(1)).save(any(VerificationAuditEvent.class));
    }

    @Test
    @DisplayName("Create Policy Exception transitions finding status and emits audit event")
    void testCreatePolicyException_AcceptedRisk() {
        when(findingRepository.findById(findingId)).thenReturn(Optional.of(testFinding));
        when(userRepository.findByUsername("secops_lead")).thenReturn(Optional.of(testUser));
        when(exceptionRepository.save(any(PolicyException.class))).thenAnswer(inv -> {
            PolicyException e = inv.getArgument(0);
            e.setId(UUID.randomUUID());
            return e;
        });

        Instant expires = Instant.now().plus(60, ChronoUnit.DAYS);
        PolicyExceptionDTO exception = exceptionService.createException(
                qubeId,
                findingId,
                "ACCEPTED_RISK",
                "Compensating firewall rule in place",
                "Verified by Network Security Team",
                expires,
                "secops_lead"
        );

        assertNotNull(exception);
        assertEquals("ACCEPTED_RISK", exception.exceptionType());
        assertEquals(FindingStatus.ACCEPTED_RISK, testFinding.getStatus());
        verify(findingRepository, times(1)).save(testFinding);
        verify(auditEventRepository, times(1)).save(any(VerificationAuditEvent.class));
    }

    @Test
    @DisplayName("Revoke Policy Exception reopens finding")
    void testRevokePolicyException() {
        UUID exceptionId = UUID.randomUUID();
        PolicyException exception = PolicyException.builder()
                .id(exceptionId)
                .qubeId(qubeId)
                .finding(testFinding)
                .exceptionType("ACCEPTED_RISK")
                .status("ACTIVE")
                .approvedBy(testUser.getId())
                .reason("Compensating control")
                .build();

        when(exceptionRepository.findById(exceptionId)).thenReturn(Optional.of(exception));
        when(exceptionRepository.save(any(PolicyException.class))).thenReturn(exception);

        PolicyExceptionDTO revoked = exceptionService.revokeException(exceptionId, "secops_lead");

        assertNotNull(revoked);
        assertEquals("REVOKED", exception.getStatus());
        assertEquals(FindingStatus.REOPENED, testFinding.getStatus());
        verify(findingRepository, times(1)).save(testFinding);
        verify(auditEventRepository, times(1)).save(any(VerificationAuditEvent.class));
    }

    @Test
    @DisplayName("Evaluate expired exceptions reopens findings automatically")
    void testEvaluateExpiredExceptions() {
        PolicyException expired = PolicyException.builder()
                .id(UUID.randomUUID())
                .qubeId(qubeId)
                .finding(testFinding)
                .exceptionType("FALSE_POSITIVE")
                .status("ACTIVE")
                .approvedBy(testUser.getId())
                .expiresAt(Instant.now().minus(2, ChronoUnit.DAYS))
                .build();

        when(exceptionRepository.findByStatusAndExpiresAtBefore(eq("ACTIVE"), any(Instant.class)))
                .thenReturn(List.of(expired));

        int count = exceptionService.evaluateExpiredExceptions();

        assertEquals(1, count);
        assertEquals("EXPIRED", expired.getStatus());
        assertEquals(FindingStatus.REOPENED, testFinding.getStatus());
        verify(findingRepository, times(1)).save(testFinding);
        verify(auditEventRepository, times(1)).save(any(VerificationAuditEvent.class));
    }
}
