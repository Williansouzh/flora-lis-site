# Frontend Next.js (App Router) — imagem standalone, gerenciada com pnpm.

# ---- build stage ----
FROM node:22-alpine AS builder
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# Rede doméstica lenta derruba build com o padrão do pnpm (2 tentativas), e o
# lockfile congelado garante que a retentativa baixe exatamente os mesmos
# arquivos — então insistir é seguro.
#
# `fetch-timeout` NÃO entra aqui: no pnpm 11.8.0, definir esse setting (em
# qualquer valor, inclusive o default 60000, e tanto em kebab quanto camelCase)
# faz o install resolver o lockfile e nunca abrir uma única conexão — trava em
# "downloaded 0" para sempre, sem erro. Reproduzido fora do Docker; sem a flag,
# o mesmo install termina em ~20s. Só voltar quando o pnpm corrigir.
RUN pnpm install --frozen-lockfile \
      --config.fetch-retries=5 \
      --config.fetch-retry-maxtimeout=120000
# GIT_SHA muda a cada commit → quebra o cache a partir daqui, garantindo
# que COPY e pnpm build sempre rodem com o código mais recente.
ARG GIT_SHA=dev
ARG NEXT_PUBLIC_SENTRY_DSN=
ARG SENTRY_ORG=
ARG SENTRY_PROJECT=
ENV GIT_SHA=${GIT_SHA}
ENV SENTRY_RELEASE=${GIT_SHA}
ENV NEXT_PUBLIC_SENTRY_RELEASE=${GIT_SHA}
ENV NEXT_PUBLIC_SENTRY_DSN=${NEXT_PUBLIC_SENTRY_DSN}
ENV SENTRY_ORG=${SENTRY_ORG}
ENV SENTRY_PROJECT=${SENTRY_PROJECT}
RUN echo "sha=${GIT_SHA}" > /dev/null
COPY . .
# O build não chama a API (as páginas que a consomem são dinâmicas/no-store),
# então não é preciso AUTH_SECRET/API_URL em tempo de build.
# O token de source maps existe somente neste RUN e nunca entra em ARG, camada
# final ou ambiente do container.
RUN --mount=type=secret,id=sentry_auth_token,required=false \
    if [ -s /run/secrets/sentry_auth_token ]; then \
      export SENTRY_AUTH_TOKEN="$(cat /run/secrets/sentry_auth_token)"; \
    fi; \
    pnpm build

# ---- runtime stage ----
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
# Versão em execução — ver comentário equivalente em api/Dockerfile.
ARG GIT_SHA=dev
ENV GIT_SHA=${GIT_SHA}
# O node:22-alpine fica parado entre releases do Node, e cada CVE de pacote do
# sistema (aqui, openssl) reprova o scan da imagem mesmo sem nada nosso mudar.
# Atualizar os pacotes do Alpine no build pega a correção assim que ela chega
# ao mirror, sem esperar uma imagem nova do Node e sem fixar versão — pin de
# pacote envelhece mal e vira dívida no próximo CVE.
RUN apk upgrade --no-cache
# Executa sem root.
RUN addgroup -g 1001 -S nodejs && adduser -S nextjs -u 1001

# Remove o npm do base image: a imagem standalone do Next roda com `node` puro
# e nunca invoca npm. O npm empacotado no node:22-alpine arrasta CVEs em deps
# vendorizadas (sigstore, tar, picomatch, brace-expansion, undici) que o
# scanner de imagem aponta sem que nada em runtime as utilize.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

# O output "standalone" já traz o mínimo de node_modules + server.js.
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/scripts/start-web-production.mjs ./start-web-production.mjs

# Diretório de uploads (montado como volume no compose). Dono = nextjs para
# que o processo consiga gravar; o volume herda essa permissão na criação.
RUN mkdir -p /app/uploads && chown nextjs:nodejs /app/uploads
ENV UPLOADS_DIR=/app/uploads

USER nextjs
EXPOSE 3000
ENV PORT=3000 HOSTNAME=0.0.0.0
CMD ["node", "start-web-production.mjs"]
