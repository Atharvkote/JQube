package net.jqube.server.configs.properties;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Configuration
@ConfigurationProperties(prefix = "github.webhook")
@Getter
@Setter
public class GithubWebhookProperties {

    private String secret = "jqube-webhook-secret-key-32bytes";

}
