# ---- build stage ----
FROM node:22-alpine AS builder
WORKDIR /app
# Não baixar o binário do mongod (só serve aos testes e2e, não à imagem).
ENV MONGOMS_DISABLE_POSTINSTALL=1
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
# GIT_SHA muda a cada commit → quebra o cache a partir daqui.
ARG GIT_SHA=dev
RUN echo "sha=${GIT_SHA}" > /dev/null
COPY . .
RUN pnpm build

# ---- runtime stage ----
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
# Versão em execução. Antes o GIT_SHA existia só no build (um `echo` para
# /dev/null quebrar cache) e morria ali — não havia como responder "qual commit
# está no ar?" sem abrir o servidor.
ARG GIT_SHA=dev
ENV GIT_SHA=${GIT_SHA}
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# Só dependências de produção (sem mongodb-memory-server, etc.).
RUN pnpm install --prod --frozen-lockfile && pnpm store prune
# Remove o npm do base image: o runtime usa pnpm (corepack) + `node` puro, e o
# npm empacotado no node:22-alpine arrasta CVEs em deps vendorizadas
# (sigstore, tar, picomatch, brace-expansion, undici) que o scanner de imagem
# aponta sem que nada em runtime as utilize. corepack/pnpm não dependem do npm.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
COPY --from=builder /app/dist ./dist
EXPOSE 4000
USER node
CMD ["node", "dist/main.js"]
