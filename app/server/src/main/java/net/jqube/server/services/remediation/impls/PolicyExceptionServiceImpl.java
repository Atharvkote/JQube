package net.jqube.server.services.remediation.impls;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.dtos.remediation.PolicyExceptionDTO;
import net.jqube.server.enums.FindingStatus;
import net.jqube.server.models.auth.User;
import net.jqube.server.models.remediation.PolicyException;
import net.jqube.server.models.remediation.VerificationAuditEvent;
import net.jqube.server.models.scans.ScanFinding;
import net.jqube.server.repositories.PolicyExceptionRepository;
import net.jqube.server.repositories.ScanFindingRepository;
import net.jqube.server.repositories.UserRepository;
import net.jqube.server.repositories.VerificationAuditEventRepository;
import net.jqube.server.services.remediation.PolicyExceptionService;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class PolicyExceptionServiceImpl implements PolicyExceptionService {

    private final PolicyExceptionRepository exceptionRepository;
    private final ScanFindingRepository findingRepository;
    private final UserRepository userRepository;
    private final VerificationAuditEventRepository auditEventRepository;

    @Override
    @Transactional
    public PolicyExceptionDTO createException(UUID qubeId, UUID findingId, String exceptionType, String reason, String justification, Instant expiresAt, String username) {
        log.info("Creating policy exception for finding {} of type {} by {}", findingId, exceptionType, username);
        ScanFinding finding = findingRepository.findById(findingId)
                .orElseThrow(() -> new IllegalArgumentException("Finding not found: " + findingId));

        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new IllegalArgumentException("User not found: " + username));

        PolicyException exception = PolicyException.builder()
                .qubeId(qubeId)
                .finding(finding)
                .exceptionType(exceptionType != null ? exceptionType : "ACCEPTED_RISK")
                .reason(reason != null ? reason : "Accepted risk approved by security team")
                .justification(justification)
                .approvedBy(user.getId())
                .approvedByUsername(user.getUsername())
                .expiresAt(expiresAt)
                .status("ACTIVE")
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();

        PolicyException saved = exceptionRepository.save(exception);

        // Update finding status
        FindingStatus previousStatus = finding.getStatus();
        if ("FALSE_POSITIVE".equalsIgnoreCase(exceptionType)) {
            finding.setStatus(FindingStatus.FALSE_POSITIVE);
        } else {
            finding.setStatus(FindingStatus.ACCEPTED_RISK);
        }
        findingRepository.save(finding);

        // Record audit event
        auditEventRepository.save(VerificationAuditEvent.builder()
                .qubeId(qubeId)
                .targetType("EXCEPTION")
                .targetId(saved.getId())
                .action("EXCEPTION_CREATED")
                .actorId(user.getId())
                .actorUsername(user.getUsername())
                .previousState(previousStatus.name())
                .newState(finding.getStatus().name())
                .detailsJson(String.format("{\"reason\":\"%s\",\"type\":\"%s\",\"expiresAt\":\"%s\"}",
                        reason, exceptionType, expiresAt))
                .build());

        return mapToDTO(saved);
    }

    @Override
    @Transactional
    public PolicyExceptionDTO revokeException(UUID exceptionId, String username) {
        PolicyException exception = exceptionRepository.findById(exceptionId)
                .orElseThrow(() -> new IllegalArgumentException("Policy exception not found: " + exceptionId));

        exception.setStatus("REVOKED");
        exception.setUpdatedAt(Instant.now());
        PolicyException saved = exceptionRepository.save(exception);

        // Reopen finding
        ScanFinding finding = exception.getFinding();
        if (finding != null) {
            finding.setStatus(FindingStatus.REOPENED);
            findingRepository.save(finding);
        }

        auditEventRepository.save(VerificationAuditEvent.builder()
                .qubeId(exception.getQubeId())
                .targetType("EXCEPTION")
                .targetId(exception.getId())
                .action("EXCEPTION_REVOKED")
                .actorUsername(username)
                .previousState("ACTIVE")
                .newState("REVOKED")
                .detailsJson("{\"reason\":\"Exception revoked by user\"}")
                .build());

        return mapToDTO(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public List<PolicyExceptionDTO> getExceptionsForQube(UUID qubeId) {
        return exceptionRepository.findByQubeId(qubeId).stream().map(this::mapToDTO).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<PolicyExceptionDTO> getExceptionsForFinding(UUID findingId) {
        return exceptionRepository.findByFindingId(findingId).stream().map(this::mapToDTO).toList();
    }

    @Override
    @Scheduled(fixedRate = 3600000) // Hourly expiry evaluation
    @Transactional
    public int evaluateExpiredExceptions() {
        List<PolicyException> expired = exceptionRepository.findByStatusAndExpiresAtBefore("ACTIVE", Instant.now());
        int count = 0;
        for (PolicyException ex : expired) {
            log.info("Policy exception {} expired on {}. Reopening finding {}", ex.getId(), ex.getExpiresAt(), ex.getFinding().getId());
            ex.setStatus("EXPIRED");
            ex.setUpdatedAt(Instant.now());
            exceptionRepository.save(ex);

            ScanFinding finding = ex.getFinding();
            if (finding != null) {
                finding.setStatus(FindingStatus.REOPENED);
                findingRepository.save(finding);
            }

            auditEventRepository.save(VerificationAuditEvent.builder()
                    .qubeId(ex.getQubeId())
                    .targetType("EXCEPTION")
                    .targetId(ex.getId())
                    .action("EXCEPTION_EXPIRED")
                    .previousState("ACTIVE")
                    .newState("EXPIRED")
                    .detailsJson("{\"message\":\"Automated re-evaluation expired policy exception\"}")
                    .build());
            count++;
        }
        return count;
    }

    private PolicyExceptionDTO mapToDTO(PolicyException ex) {
        return PolicyExceptionDTO.builder()
                .id(ex.getId())
                .qubeId(ex.getQubeId())
                .findingId(ex.getFinding() != null ? ex.getFinding().getId() : null)
                .findingTitle(ex.getFinding() != null ? ex.getFinding().getTitle() : "")
                .findingCwe(ex.getFinding() != null ? ex.getFinding().getCwe() : "")
                .findingSeverity(ex.getFinding() != null && ex.getFinding().getSeverity() != null ? ex.getFinding().getSeverity().name() : "MEDIUM")
                .exceptionType(ex.getExceptionType())
                .reason(ex.getReason())
                .justification(ex.getJustification())
                .approvedBy(ex.getApprovedBy())
                .approvedByUsername(ex.getApprovedByUsername())
                .expiresAt(ex.getExpiresAt())
                .status(ex.getStatus())
                .isExpired(ex.isExpired())
                .createdAt(ex.getCreatedAt())
                .updatedAt(ex.getUpdatedAt())
                .build();
    }
}
