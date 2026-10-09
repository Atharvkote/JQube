package net.jqube.server.services.remediation;

import net.jqube.server.dtos.remediation.SecurityReportDTO;

import java.util.UUID;

public interface SecurityReportService {

    /**
     * Generates or fetches the comprehensive DevSecOps security report for a scan job.
     */
    SecurityReportDTO getSecurityReport(UUID scanJobId);

    /**
     * Generates a self-contained, beautifully styled HTML security report document.
     */
    String generateHtmlReport(UUID scanJobId);

    /**
     * Generates a CSV data export of all findings and remediation statuses for a scan job.
     */
    byte[] generateCsvReport(UUID scanJobId);
}
