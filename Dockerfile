# Frontend Next.js (App Router) — imagem standalone, gerenciada com pnpm.

# ---- build stage ----
FROM node:22-alpine AS builder
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
# GIT_SHA muda a cada commit → quebra o cache a partir daqui, garantindo
# que COPY e pnpm build sempre rodem com o código mais recente.
ARG GIT_SHA=dev
RUN echo "sha=${GIT_SHA}" > /dev/null
COPY . .
# O build não chama a API (as páginas que a consomem são dinâmicas/no-store),
# então não é preciso AUTH_SECRET/API_URL em tempo de build.
RUN pnpm build

# ---- runtime stage ----
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
# Versão em execução — ver comentário equivalente em api/Dockerfile.
ARG GIT_SHA=dev
ENV GIT_SHA=${GIT_SHA}
# Executa sem root.
RUN addgroup -g 1001 -S nodejs && adduser -S nextjs -u 1001

# O output "standalone" já traz o mínimo de node_modules + server.js.
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# Diretório de uploads (montado como volume no compose). Dono = nextjs para
# que o processo consiga gravar; o volume herda essa permissão na criação.
RUN mkdir -p /app/uploads && chown nextjs:nodejs /app/uploads
ENV UPLOADS_DIR=/app/uploads

USER nextjs
EXPOSE 3000
ENV PORT=3000 HOSTNAME=0.0.0.0
CMD ["node", "server.js"]
