package net.jqube.server.configs.properties;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;

@Getter
@Setter
@ConfigurationProperties(prefix = "jqube.internal")
public class InternalServiceProperties {

    private String apiToken = "jqube-internal-secret-token-change-in-prod";
}
