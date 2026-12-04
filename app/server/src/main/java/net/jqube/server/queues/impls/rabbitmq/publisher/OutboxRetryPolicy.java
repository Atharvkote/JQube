package net.jqube.server.queues.impls.rabbitmq.publisher;

import java.time.Instant;

public final class OutboxRetryPolicy {

    private static final long[] BACKOFF_SECONDS = {0, 5, 15, 45, 120};

    private OutboxRetryPolicy() {}

    public static Instant calculateNextAttempt(int currentAttempt) {
        int index = Math.min(Math.max(currentAttempt - 1, 0), BACKOFF_SECONDS.length - 1);
        long delaySeconds = BACKOFF_SECONDS[index];
        return Instant.now().plusSeconds(delaySeconds);
    }

    public static boolean isPermanentFailure(Throwable ex) {
        if (ex == null) {
            return false;
        }
        String name = ex.getClass().getSimpleName();
        String msg = ex.getMessage() != null ? ex.getMessage().toLowerCase() : "";
        return name.contains("Json")
                || name.contains("Unroutable")
                || name.contains("IllegalArgument")
                || msg.contains("unroutable")
                || msg.contains("json");
    }
}
