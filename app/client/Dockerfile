# ============================================================
# Stage 1 — Build Frontend Assets
# ============================================================
FROM node:20-alpine AS builder

WORKDIR /app

# Enable Corepack and pnpm matching lockfile
RUN corepack enable && corepack prepare pnpm@10 --activate

# Copy package files and pnpm lockfile
COPY package.json pnpm-lock.yaml ./

# Install dependencies with frozen lockfile
RUN pnpm install --frozen-lockfile

# Copy source code and build config
COPY . .

# Build production bundle
RUN pnpm run build

# ============================================================
# Stage 2 — Production Nginx Static Server
# ============================================================
FROM nginx:alpine AS runner

COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/nginx.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
