package net.jqube.server.filters;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Production Token-Bucket Rate Limiter.
 * Protects authentication and webhook endpoints against abuse and brute-force attacks.
 * Emits HTTP 429 (Too Many Requests) with Retry-After and X-RateLimit headers.
 */
@Slf4j
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 5)
public class RateLimitingFilter extends OncePerRequestFilter {

    private static final int PUBLIC_RPM_LIMIT = 120; // 120 requests per minute
    private static final int WINDOW_MS = 60_000;

    private static class TokenBucket {
        final long windowStart;
        final AtomicInteger counter;

        TokenBucket(long windowStart) {
            this.windowStart = windowStart;
            this.counter = new AtomicInteger(1);
        }
    }

    private final Map<String, TokenBucket> buckets = new ConcurrentHashMap<>();

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {

        String path = request.getRequestURI();
        
        // Apply rate limits to public APIs (Auth, Webhooks) and overall traffic
        if (path.startsWith("/api/v1/auth") || path.startsWith("/api/v1/webhooks")) {
            String clientIp = resolveClientIp(request);
            long now = System.currentTimeMillis();

            TokenBucket bucket = buckets.compute(clientIp, (key, existing) -> {
                if (existing == null || (now - existing.windowStart) > WINDOW_MS) {
                    return new TokenBucket(now);
                }
                existing.counter.incrementAndGet();
                return existing;
            });

            int requestCount = bucket.counter.get();
            int remaining = Math.max(0, PUBLIC_RPM_LIMIT - requestCount);

            response.setHeader("X-RateLimit-Limit", String.valueOf(PUBLIC_RPM_LIMIT));
            response.setHeader("X-RateLimit-Remaining", String.valueOf(remaining));

            if (requestCount > PUBLIC_RPM_LIMIT) {
                log.warn("Rate limit exceeded for client IP {} on path {}", clientIp, path);
                response.setStatus(429); // HTTP 429 Too Many Requests
                response.setHeader("Retry-After", "60");
                response.setContentType("application/json");
                response.getWriter().write("{\"success\":false,\"status\":429,\"message\":\"Rate limit exceeded. Please wait 60 seconds before retrying.\"}");
                return;
            }
        }

        filterChain.doFilter(request, response);
    }

    private String resolveClientIp(HttpServletRequest request) {
        String xForwardedFor = request.getHeader("X-Forwarded-For");
        if (xForwardedFor != null && !xForwardedFor.isBlank()) {
            return xForwardedFor.split(",")[0].trim();
        }
        return request.getRemoteAddr() != null ? request.getRemoteAddr() : "unknown";
    }
}
