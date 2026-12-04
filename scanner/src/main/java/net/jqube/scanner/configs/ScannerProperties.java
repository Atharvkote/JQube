package net.jqube.scanner.configs;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.ArrayList;
import java.util.List;

@Getter
@Setter
@ConfigurationProperties(prefix = "jqube")
public class ScannerProperties {

    private RabbitMqProperties rabbitmq = new RabbitMqProperties();
    private ScannerConfig scanner = new ScannerConfig();
    private ServerConfig server = new ServerConfig();

    @Getter
    @Setter
    public static class ServerConfig {
        private String baseUrl = "http://localhost:8081";
        private String apiToken = "jqube-internal-secret-token-change-in-prod";
        private int timeoutSeconds = 30;
        private int maxRetries = 3;
        private long retryBackoffMs = 1000;
    }

    @Getter
    @Setter
    public static class RabbitMqProperties {
        private String scanCommandExchange = "jqube.scan.command";
        private String scanResultExchange = "jqube.scan.result";
        private String scanJobQueue = "jqube.scan.jobs";
        private String scanResultQueue = "jqube.scan.results";
        private String verificationJobQueue = "jqube.verification.jobs";
        private String scanDeadLetterExchange = "jqube.scan.dlx";
        private String scanDeadLetterQueue = "jqube.scan.dead";
        private String scanRequestedRoutingKey = "scan.requested";
        private String scanCompletedRoutingKey = "scan.completed";
        private String scanDeadLetterRoutingKey = "scan.dead";
        private String scanLogRoutingKey = "scan.log";
        private String verificationRequestedRoutingKey = "verification.requested";
    }

    @Getter
    @Setter
    public static class ScannerConfig {
        private WorkspaceConfig workspace = new WorkspaceConfig();
        private SecurityConfig security = new SecurityConfig();
        private DockerConfig docker = new DockerConfig();
        private ConcurrencyConfig concurrency = new ConcurrencyConfig();
    }

    @Getter
    @Setter
    public static class WorkspaceConfig {
        private String rootDir = "C:/Project/JQube-workspaces";
        private String sourcesDir = "C:/Project/JQube-workspaces/sources";
        private String reportsDir = "C:/Project/JQube-workspaces/reports";
        private boolean retainSources = true;
        private boolean retainReports = true;
        private int gitCloneTimeoutSeconds = 600;
    }

    @Getter
    @Setter
    public static class SecurityConfig {
        private List<String> allowedGitHosts = new ArrayList<>(List.of("github.com", "gitlab.com", "bitbucket.org"));
        private boolean allowLocalRepoPath = false;
    }

    @Getter
    @Setter
    public static class DockerConfig {
        private String executable = "docker";
        private String semgrepImage = "semgrep/semgrep:1.80.0";
        private String gitleaksImage = "zricethezav/gitleaks:v8.18.1";
        private String trivyImage = "aquasec/trivy:0.51.1";
        private String memoryLimit = "2g";
        private String cpusLimit = "2.0";
        private int pidsLimit = 256;
        private int toolTimeoutSeconds = 300;
        private int overallJobTimeoutSeconds = 900;
    }

    @Getter
    @Setter
    public static class ConcurrencyConfig {
        private int maxConcurrentJobs = 2;
    }
}
