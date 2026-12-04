package net.jqube.server.configs;

// Filters
import net.jqube.server.configs.properties.InternalServiceProperties;
import net.jqube.server.filters.AuthenticationFilter;
import net.jqube.server.filters.InternalAuthenticationFilter;
import net.jqube.server.filters.RateLimitingFilter;

// Deps
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.authentication.AuthenticationProvider;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

// Annotations
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
@EnableConfigurationProperties(InternalServiceProperties.class)
public class SecurityConfiguration {

    private final AuthenticationProvider authenticationProvider;
    private final AuthenticationFilter authFilter;
    private final InternalAuthenticationFilter internalAuthFilter;
    private final RateLimitingFilter rateLimitingFilter;
    private final CORSConfiguration corsConfiguration;

    public SecurityConfiguration(
            AuthenticationProvider authenticationProvider,
            AuthenticationFilter authFilter,
            InternalAuthenticationFilter internalAuthFilter,
            RateLimitingFilter rateLimitingFilter,
            CORSConfiguration corsConfiguration
    ) {
        this.authenticationProvider = authenticationProvider;
        this.authFilter = authFilter;
        this.internalAuthFilter = internalAuthFilter;
        this.rateLimitingFilter = rateLimitingFilter;
        this.corsConfiguration = corsConfiguration;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .csrf(AbstractHttpConfigurer::disable)
                .cors(
                        cors -> cors.configurationSource(
                                corsConfiguration.corsConfigurationSource()
                        )
                )
                .headers(headers -> headers
                        .frameOptions(frame -> frame.deny())
                        .contentTypeOptions(Customizer.withDefaults())
                        .httpStrictTransportSecurity(hsts -> hsts.includeSubDomains(true).maxAgeInSeconds(31536000))
                        .contentSecurityPolicy(csp -> csp.policyDirectives("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self' http://localhost:* ws://localhost:*"))
                )
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint((request, response, authException) -> {
                            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                            response.setContentType("application/json");
                            response.getWriter().write("{\"success\":false,\"message\":\"Unauthorized: " + authException.getMessage() + "\"}");
                        })
                        .accessDeniedHandler((request, response, accessDeniedException) -> {
                            response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                            response.setContentType("application/json");
                            response.getWriter().write("{\"success\":false,\"message\":\"Forbidden: " + accessDeniedException.getMessage() + "\"}");
                        })
                )
                .authorizeHttpRequests(authorize -> authorize
                        // Public endpoints that do not require authentication
                        .requestMatchers("/api/v1/auth/**").permitAll()
                        .requestMatchers("/health/**", "/health", "/api/v1/health/**", "/api/v1/health").permitAll()
                        .requestMatchers("/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/github/callback").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/webhooks/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/scans/stream/**").hasAnyRole("ADMIN", "USER", "VIEWER")
                        .requestMatchers(HttpMethod.DELETE, "/api/v1/github/disconnect").hasAnyRole("ADMIN", "USER")
                        // Dedicated internal service endpoints protected by internal authentication
                        .requestMatchers("/api/v1/internal/**").hasRole("INTERNAL_SERVICE")
                        // Role-based access for user endpoints
                        .requestMatchers(HttpMethod.GET).hasAnyRole("ADMIN", "USER", "VIEWER")
                        .requestMatchers(HttpMethod.POST).hasAnyRole("ADMIN", "USER")
                        .requestMatchers(HttpMethod.PUT).hasAnyRole("ADMIN", "USER")
                        .requestMatchers(HttpMethod.PATCH).hasAnyRole("ADMIN", "USER")
                        .requestMatchers(HttpMethod.DELETE).hasAnyRole("ADMIN", "USER")
                        // All other requests must be authenticated
                        .anyRequest().authenticated()
                )
                .sessionManagement(
                        session ->
                                session.sessionCreationPolicy(SessionCreationPolicy.STATELESS)
                )
                .authenticationProvider(authenticationProvider)
                .addFilterBefore(rateLimitingFilter, UsernamePasswordAuthenticationFilter.class)
                .addFilterBefore(internalAuthFilter, UsernamePasswordAuthenticationFilter.class)
                .addFilterBefore(authFilter, UsernamePasswordAuthenticationFilter.class)
        ;
        return http.build();
    }
}
