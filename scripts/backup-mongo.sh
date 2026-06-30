#!/usr/bin/env bash
# Backup automático do MongoDB para o S3 (ou diretório local).
#
# Variáveis de ambiente esperadas:
#   MONGO_URL       — URI de conexão completa (ex.: mongodb://user:pass@host:27017/db)
#   S3_BUCKET       — bucket S3 destino (ex.: flora-lis-backups)
#   S3_REGION       — região AWS (default: us-east-1)
#   AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY — credenciais AWS (opcional se usar IAM role)
#   BACKUP_DIR      — diretório local temporário (default: /tmp/mongo-backup)
#
# Uso:
#   chmod +x scripts/backup-mongo.sh
#   ./scripts/backup-mongo.sh
#
# Para rodar via cron diário às 3h (no EC2):
#   0 3 * * * /home/ec2-user/flora-lis-site/scripts/backup-mongo.sh >> /var/log/mongo-backup.log 2>&1

set -euo pipefail

MONGO_URL="${MONGO_URL:?MONGO_URL não definido}"
S3_BUCKET="${S3_BUCKET:-}"
S3_REGION="${S3_REGION:-us-east-1}"
BACKUP_DIR="${BACKUP_DIR:-/tmp/mongo-backup}"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
DUMP_DIR="$BACKUP_DIR/dump_$TIMESTAMP"
ARCHIVE="$BACKUP_DIR/flora-lis_$TIMESTAMP.tar.gz"

echo "[backup] Iniciando dump em $DUMP_DIR ..."
mkdir -p "$DUMP_DIR"

mongodump --uri="$MONGO_URL" --out="$DUMP_DIR" --quiet

echo "[backup] Comprimindo ..."
tar -czf "$ARCHIVE" -C "$DUMP_DIR" .
rm -rf "$DUMP_DIR"

echo "[backup] Arquivo: $ARCHIVE ($(du -sh "$ARCHIVE" | cut -f1))"

if [[ -n "$S3_BUCKET" ]]; then
  S3_KEY="backups/flora-lis_$TIMESTAMP.tar.gz"
  echo "[backup] Enviando para s3://$S3_BUCKET/$S3_KEY ..."
  aws s3 cp "$ARCHIVE" "s3://$S3_BUCKET/$S3_KEY" --region "$S3_REGION"
  echo "[backup] Upload concluído."

  # Mantém apenas os últimos 30 backups no S3.
  echo "[backup] Limpando backups antigos (mantendo os 30 mais recentes) ..."
  aws s3 ls "s3://$S3_BUCKET/backups/" --region "$S3_REGION" \
    | sort -k1,2 \
    | head -n -30 \
    | awk '{print $4}' \
    | while read -r key; do
        aws s3 rm "s3://$S3_BUCKET/backups/$key" --region "$S3_REGION"
        echo "[backup] Removido: $key"
      done

  rm -f "$ARCHIVE"
else
  echo "[backup] S3_BUCKET não definido — backup salvo localmente em $ARCHIVE"
  # Mantém apenas os últimos 7 arquivos locais.
  ls -t "$BACKUP_DIR"/flora-lis_*.tar.gz 2>/dev/null | tail -n +8 | xargs rm -f || true
fi

echo "[backup] Concluído em $(date)."
