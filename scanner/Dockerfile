# ============================================================
# Stage 1 — Build
# ============================================================
FROM maven:3.9.11-eclipse-temurin-17 AS builder

WORKDIR /build

COPY pom.xml .
RUN mvn dependency:go-offline -B

COPY src ./src
RUN mvn clean package -DskipTests -B

# ============================================================
# Stage 2 — Runtime
# ============================================================
FROM eclipse-temurin:17-jre-jammy AS runtime

# Install Git, Docker CLI, and procps for daemon management
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
        git \
        ca-certificates \
        curl \
        gnupg \
        procps && \
    install -m 0755 -d /etc/apt/keyrings && \
    curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg && \
    chmod a+r /etc/apt/keyrings/docker.gpg && \
    echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu jammy stable" | tee /etc/apt/sources.list.d/docker.list > /dev/null && \
    apt-get update && \
    apt-get install -y --no-install-recommends docker-ce-cli && \
    apt-get clean && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Create workspace root directory
RUN mkdir -p /tmp/jqube/workspaces/sources /tmp/jqube/workspaces/reports

COPY --from=builder /build/target/*.jar app.jar

HEALTHCHECK --interval=20s --timeout=5s --start-period=15s --retries=3 \
    CMD pgrep -f "java" || exit 1

ENTRYPOINT ["java", "-jar", "app.jar"]
