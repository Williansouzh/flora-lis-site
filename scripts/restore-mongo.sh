#!/usr/bin/env bash
#
# Restauração do MongoDB a partir de um dump do serviço `backup`.
#
# LEIA E TESTE ANTES DE PRECISAR. Um backup nunca restaurado não é um backup —
# é um arquivo. Rode o modo --dry-run num banco descartável pelo menos uma vez
# por trimestre e depois do primeiro deploy.
#
# Uso:
#   scripts/restore-mongo.sh --list
#   scripts/restore-mongo.sh --dry-run flora-lis_20260721_030000.archive.gz
#   scripts/restore-mongo.sh flora-lis_20260721_030000.archive.gz
#
# Variáveis:
#   COMPOSE_FILE      default: docker-compose.prod.yml
#   BACKUP_S3_BUCKET  se definido, --list e a busca também olham no S3
#
set -euo pipefail

COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
COMPOSE=(docker compose -f "$COMPOSE_FILE")
# O compose de produção declara `${API_IMAGE:?}` / `${WEB_IMAGE:?}`, e o
# docker resolve TODAS as variáveis do arquivo antes de executar qualquer
# serviço — mesmo um `run` que não usa nenhuma delas. O deploy
# grava as tags em `.image-tags` e sempre invoca o compose com os dois
# env-files; sem repetir isso aqui, o script morre com "required variable
# API_IMAGE is missing a value" sem chegar a fazer nada.
if [[ -f .env ]]; then COMPOSE+=(--env-file .env); fi
if [[ -f .image-tags ]]; then COMPOSE+=(--env-file .image-tags); fi
DRY_RUN=0

die() { echo "erro: $*" >&2; exit 1; }

usage() {
  sed -n '2,20p' "$0" | sed 's/^# \{0,1\}//'
  exit "${1:-0}"
}

# ── Argumentos ───────────────────────────────────────────────────────────────
ARCHIVE=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --list)    ACTION=list; shift ;;
    --dry-run) DRY_RUN=1; shift ;;
    -h|--help) usage 0 ;;
    -*)        die "opção desconhecida: $1" ;;
    *)         ARCHIVE="$1"; shift ;;
  esac
done

# ── Listagem ─────────────────────────────────────────────────────────────────
if [[ "${ACTION:-}" == "list" ]]; then
  echo "Dumps no volume local (mais recentes primeiro):"
  "${COMPOSE[@]}" run --rm --no-deps --entrypoint sh backup \
    -c 'ls -lht /backups/flora-lis_*.archive.gz 2>/dev/null || echo "  (nenhum)"'
  if [[ -n "${BACKUP_S3_BUCKET:-}" ]]; then
    echo
    echo "Dumps no S3 (s3://$BACKUP_S3_BUCKET/mongo/):"
    aws s3 ls "s3://$BACKUP_S3_BUCKET/mongo/" | sort -r | head -20
  fi
  exit 0
fi

[[ -n "$ARCHIVE" ]] || usage 1

# ── Confirmação ──────────────────────────────────────────────────────────────
# `--drop` apaga cada coleção antes de reinserir. Num SaaS multi-tenant isso
# atinge TODAS as lojas de uma vez — daí a confirmação explícita.
if [[ "$DRY_RUN" -eq 0 ]]; then
  cat <<AVISO

  ┌───────────────────────────────────────────────────────────────────┐
  │  ATENÇÃO: restauração DESTRUTIVA                                  │
  │                                                                   │
  │  Isto vai APAGAR e recriar as coleções do banco com o conteúdo    │
  │  de $ARCHIVE
  │  Todos os dados gravados DEPOIS desse dump serão perdidos, em     │
  │  TODAS as lojas do SaaS.                                          │
  └───────────────────────────────────────────────────────────────────┘

AVISO
  read -r -p 'Digite "restaurar" para continuar: ' confirm
  [[ "$confirm" == "restaurar" ]] || die "cancelado."

  echo "[restore] Dump de segurança do estado ATUAL antes de sobrescrever..."
  PRE="pre-restore_$(date +%Y%m%d_%H%M%S).archive.gz"
  "${COMPOSE[@]}" exec -T mongo sh -c \
    "mongodump --uri='mongodb://mongo:27017/?replicaSet=rs0' --oplog --gzip --archive" \
    > "/tmp/$PRE"
  echo "[restore] Estado anterior salvo em /tmp/$PRE"
fi

# ── Restauração ──────────────────────────────────────────────────────────────
# A API é parada durante a restauração: escritas concorrentes durante um
# --drop deixariam o banco num estado misto entre o dump e o tráfego novo.
if [[ "$DRY_RUN" -eq 0 ]]; then
  echo "[restore] Parando api e web..."
  "${COMPOSE[@]}" stop api web
fi

RESTORE_FLAGS=(--gzip --archive="/backups/$ARCHIVE" --oplogReplay)
if [[ "$DRY_RUN" -eq 1 ]]; then
  echo "[restore] DRY RUN — validando que o arquivo abre e lendo o índice."
  "${COMPOSE[@]}" run --rm --no-deps --entrypoint sh backup -c \
    "test -f '/backups/$ARCHIVE' || { echo 'arquivo não encontrado'; exit 1; }
     gzip -t '/backups/$ARCHIVE' && echo '[restore] gzip íntegro'
     mongorestore --gzip --archive='/backups/$ARCHIVE' --dryRun -v 2>&1 | tail -20"
  echo "[restore] Dry run concluído — nada foi alterado."
  exit 0
fi

echo "[restore] Restaurando $ARCHIVE ..."
"${COMPOSE[@]}" run --rm --entrypoint mongorestore backup \
  --uri="mongodb://mongo:27017/?replicaSet=rs0" --drop "${RESTORE_FLAGS[@]}"

echo "[restore] Subindo api e web..."
"${COMPOSE[@]}" up -d api web

echo "[restore] Concluído. Verifique /api/v1/health/ready e uma loja real antes de liberar."
