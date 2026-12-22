#!/usr/bin/env bash
# Backup diário do banco do MercadoFlow (agendado em /etc/cron.d/mercadoflow-backup).
#
# Antes só havia pg_dump no deploy: semana sem deploy deixava até 7 dias sem
# cópia, além do backup semanal da Hostinger. Roda todo dia em pasta própria
# (backups/daily), fora da rotação do deploy (backups/backup_*.dump).
#
# Guarda só o backup mais recente (21/12/2026, pedido do dono): o disco da VPS
# compartilhada chegou a 99% com 15 dumps de ~700 MB. Fez um novo e ele passou
# no pg_restore -l, o anterior é apagado; se o novo falha, o anterior fica.
set -euo pipefail

APP_DIR="${APP_DIR:-/root/mercadoflow-web}"
DEST="${APP_DIR}/backups/daily"
CONTAINER="mercadoflow-postgres"
DEPLOY_LOCK="${DEPLOY_LOCK:-/var/lock/mercadoflow-deploy.lock}"

log() { echo "$(date '+%F %T') backup-daily: $*"; }

# Não disputa o banco com um deploy em andamento (o deploy também faz dump).
exec 9>"$DEPLOY_LOCK"
if ! flock -n 9; then
  log "deploy em andamento; backup pulado neste ciclo"
  exit 0
fi

if ! docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  log "contêiner $CONTAINER fora do ar; backup pulado"
  exit 1
fi

mkdir -p "$DEST"
chmod 700 "$DEST"
file="${DEST}/daily_$(date +%Y%m%d_%H%M%S).dump"
tmp="${file}.partial"

# Prioridade baixa dentro do contêiner: o pg_dump é filho do containerd, não
# deste shell, então um nice aqui fora não o alcançava (medido em 05/11/2026:
# ~1 h a 56% de um núcleo). zstd:3 como no deploy: zstd:6 gastava CPU de sobra
# para um arquivo pouco menor.
if docker exec "$CONTAINER" sh -c \
    'nice -n 15 pg_dump -Fc -Z zstd:3 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' > "$tmp"; then
  # Confere que o arquivo é um dump legível antes de considerá-lo válido.
  if docker exec -i "$CONTAINER" pg_restore -l < "$tmp" > /dev/null; then
    mv "$tmp" "$file"
    chmod 600 "$file"
    log "ok: $(basename "$file") ($(du -h "$file" | cut -f1))"
  else
    rm -f "$tmp"
    log "ERRO: dump gerado não passou no pg_restore -l"
    exit 1
  fi
else
  rm -f "$tmp"
  log "ERRO: pg_dump falhou"
  exit 1
fi

# Só chega aqui com o dump novo validado: apaga todos os anteriores.
find "$DEST" -maxdepth 1 -name 'daily_*.dump' ! -name "$(basename "$file")" -print -delete | sed 's/^/removido: /'
