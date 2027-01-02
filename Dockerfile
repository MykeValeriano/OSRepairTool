# Stage 1: Build the static Vite SPA
FROM node:22-alpine AS builder
WORKDIR /app

# Install dependencies (--legacy-peer-deps avoids npm ERESOLVE on vite@8's optional esbuild peer range)
COPY package.json ./
RUN npm install --no-audit --no-fund --legacy-peer-deps

# Copy source and build production bundle into /app/dist
COPY index.html tsconfig.json vite.config.ts metadata.json ./
COPY src ./src
RUN npm run build

# Stage 2: Serve static assets with unprivileged Nginx
FROM nginxinc/nginx-unprivileged:1.27-alpine AS runner

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/healthz >/dev/null || exit 1

CMD ["nginx", "-g", "daemon off;"]
