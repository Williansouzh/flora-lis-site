# ---- build stage ----
FROM node:22-alpine AS builder
WORKDIR /app
# Não baixar o binário do mongod (só serve aos testes e2e, não à imagem).
ENV MONGOMS_DISABLE_POSTINSTALL=1
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# Mesma resiliência de rede do Dockerfile do front — inclusive a ausência
# deliberada de `fetch-timeout`, que trava o pnpm 11.8.0; ver o comentário lá.
RUN pnpm install --frozen-lockfile \
      --config.fetch-retries=5 \
      --config.fetch-retry-maxtimeout=120000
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
# O node:22-alpine fica parado entre releases do Node, e cada CVE de pacote do
# sistema (aqui, openssl) reprova o scan da imagem mesmo sem nada nosso mudar.
# Atualizar os pacotes do Alpine no build pega a correção assim que ela chega
# ao mirror, sem esperar uma imagem nova do Node e sem fixar versão — pin de
# pacote envelhece mal e vira dívida no próximo CVE.
RUN apk upgrade --no-cache
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# Só dependências de produção (sem mongodb-memory-server, etc.).
# Toda a toolchain de instalação (npm do base image, corepack e o bundle do
# pnpm que o corepack cacheia em ~/.cache) só serve AQUI, no build. O runtime
# é `node dist/main.js` puro. Deixá-los na imagem final arrasta CVEs em deps
# vendorizadas (npm: sigstore/tar/picomatch/brace-expansion; pnpm: tar/undici)
# que o scanner aponta sem que nada em runtime as utilize — então remove tudo
# no mesmo passo, depois do install.
RUN pnpm install --prod --frozen-lockfile \
      --config.fetch-retries=5 \
      --config.fetch-retry-maxtimeout=120000 \
    && pnpm store prune \
    && rm -rf \
       /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
       /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
       /usr/local/bin/pnpm /usr/local/bin/pnpmd /usr/local/bin/yarn /usr/local/bin/yarnpkg \
       /root/.cache/node/corepack /root/.local/share/pnpm
COPY --from=builder /app/dist ./dist
EXPOSE 4000
USER node
CMD ["node", "dist/main.js"]
