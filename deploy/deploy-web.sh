#!/usr/bin/env bash
set -Eeuo pipefail

# Um deploy por vez.
#
# O workflow tem "concurrency: cancel-in-progress", mas isso cancela o job no
# GitHub — nao o processo do outro lado do ssh. O script continua rodando orfao
# na VPS. Em 14/09 dois deploys ficaram ativos ao mesmo tempo e os dois pg_dump
# escreviam no MESMO /tmp/pdv2cloud_backup.dump, o que corrompe o backup
# pre-migracao e deixa a ordem de termino decidir qual versao do codigo vence.
#
# Aqui o deploy novo TOMA o lugar do antigo, em vez de recusar-se a rodar: um
# push mais recente representa a intencao mais atual, e desistir deixaria a
# producao presa a um orfao que ninguem vai matar.
DEPLOY_LOCK="${DEPLOY_LOCK:-/var/lock/mercadoflow-deploy.lock}"
if [[ "${DEPLOY_LOCK_ACQUIRED:-}" != "1" ]]; then
  exec 9>"$DEPLOY_LOCK"
  if ! flock -n 9; then
    anterior="$(cat "${DEPLOY_LOCK}.pid" 2>/dev/null || true)"
    if [[ -n "$anterior" ]] && kill -0 "$anterior" 2>/dev/null; then
      echo "[deploy] Ja ha um deploy em andamento (PID $anterior); encerrando-o para assumir."
      # -TERM no grupo do processo: o script tem filhos de longa duracao
      # (pg_dump, build) que precisam morrer junto, senao continuam competindo.
      kill -TERM -- "-$(ps -o pgid= -p "$anterior" | tr -d ' ')" 2>/dev/null || kill -TERM "$anterior" 2>/dev/null || true
      for _ in $(seq 1 30); do
        kill -0 "$anterior" 2>/dev/null || break
        sleep 1
      done
      kill -KILL "$anterior" 2>/dev/null || true
    fi
    flock -w 60 9 || { echo "[deploy] ERRO: nao foi possivel obter o lock de deploy" >&2; exit 1; }
  fi
  echo $$ > "${DEPLOY_LOCK}.pid"
fi

APP_DIR="${APP_DIR:-/root/mercadoflow-web}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.vps.yml}"
PROJECT_NAME="${COMPOSE_PROJECT_NAME:-mercadoflow-web}"
MERCADOFLOW_BACKEND_IMAGE="${MERCADOFLOW_BACKEND_IMAGE:-}"
MERCADOFLOW_FRONTEND_IMAGE="${MERCADOFLOW_FRONTEND_IMAGE:-}"
MERCADOFLOW_COLLECTORS_IMAGE="${MERCADOFLOW_COLLECTORS_IMAGE:-}"
MERCADOFLOW_WHATSAPP_IMAGE="${MERCADOFLOW_WHATSAPP_IMAGE:-}"
POSTGRES_VOLUME_NAME="${MERCADOFLOW_POSTGRES_VOLUME:-${PROJECT_NAME}_mercadoflow_postgres_data}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3300/health}"
HEALTH_ATTEMPTS="${HEALTH_ATTEMPTS:-24}"
HEALTH_SLEEP_SECONDS="${HEALTH_SLEEP_SECONDS:-10}"
# Servicos da aplicacao recriados a cada deploy (e na volta para a anterior).
# O PostgreSQL fica fora: recria-lo a cada deploy esvaziava o cache e deixava os
# primeiros acessos lentos. O compose so o troca quando a configuracao dele muda.
APP_SERVICES=(
  mercadoflow-backend
  mercadoflow-frontend
  mercadoflow-cron
  mercadoflow-nginx
  mercadoflow-catalog-harvester
  mercadoflow-barcode-enricher
  mercadoflow-whatsapp
)
POSTGRES_DB="${POSTGRES_DB:-pdv2cloud}"
POSTGRES_USER="${POSTGRES_USER:-pdv2cloud}"
# Role com que a APLICACAO conecta: sem superuser e sem bypassrls, para que o
# row-level security valha de fato. O Flyway e os jobs seguem com POSTGRES_USER.
APP_DB_ROLE="${APP_DB_ROLE:-mercadoflow_app}"
SUPER_ADMIN_EMAIL="${SUPER_ADMIN_EMAIL:-superadmin@mercadoflow.com}"
SUPER_ADMIN_PASSWORD="${SUPER_ADMIN_PASSWORD:-}"
SUPER_ADMIN_NAME="${SUPER_ADMIN_NAME:-Super Administrador}"
CATALOG_HARVESTER_INTERVAL_MINUTES="${CATALOG_HARVESTER_INTERVAL_MINUTES:-360}"
BARCODE_ENRICH_INTERVAL_MINUTES="${BARCODE_ENRICH_INTERVAL_MINUTES:-720}"
# Religado (23/10/2026) com a consulta por chave; ver docker-compose.vps.yml.
CATALOG_IMAGE_REPAIR_ENABLED="${CATALOG_IMAGE_REPAIR_ENABLED:-true}"
CATALOG_IMAGE_REPAIR_INITIAL_DELAY_MS="${CATALOG_IMAGE_REPAIR_INITIAL_DELAY_MS:-60000}"
CATALOG_IMAGE_REPAIR_FIXED_DELAY_MS="${CATALOG_IMAGE_REPAIR_FIXED_DELAY_MS:-21600000}"
CATALOG_IMAGE_REPAIR_BATCH_SIZE="${CATALOG_IMAGE_REPAIR_BATCH_SIZE:-300}"
CATALOG_IMAGE_REPAIR_MAX_ITEMS_PER_RUN="${CATALOG_IMAGE_REPAIR_MAX_ITEMS_PER_RUN:-250000}"
CATALOG_IMAGE_REPAIR_PROVIDER="${CATALOG_IMAGE_REPAIR_PROVIDER:-}"
# Asaas: chave de API do secret ASAAS_API_KEY. Chega em base64
# (ASAAS_API_KEY_B64) porque comeca com $ ($aact_prod_...) e o heredoc do
# workflow apagaria o resto como se fosse variavel. Ver resolve_asaas_config.
ASAAS_API_KEY_B64="${ASAAS_API_KEY_B64:-}"
ASAAS_API_KEY=""
# Contas de teste (TestUsersSeeder): vem dos GitHub Secrets, com fallback para o
# .env do servidor (ver resolve_test_users_config). Nunca sao geradas aqui: uma
# senha sorteada no servidor nao bateria com a documentada para o time.
TEST_ADMIN_PASSWORD="${TEST_ADMIN_PASSWORD:-}"
TEST_SUPER_ADMIN_PASSWORD="${TEST_SUPER_ADMIN_PASSWORD:-}"
# Chave mestra que cifra as chaves de IA que os CLIENTES cadastram (BYOK).
#
# NAO PODE MUDAR entre deploys: as chaves ja cadastradas foram cifradas com ela
# e ficariam indecifraveis. Por isso e gerada UMA vez no servidor e preservada
# do .env em diante (ver resolve_ai_config), nunca regerada a cada deploy.
AI_ENCRYPTION_KEY="${AI_ENCRYPTION_KEY:-}"
# Token de servico dos coletores de catalogo (SEG-08): substitui o login do
# superadmin nas rotas de catalogo. Gerado uma vez e preservado do .env.
CATALOG_SERVICE_TOKEN="${CATALOG_SERVICE_TOKEN:-}"
# Token entre o backend e o servico de WhatsApp (QR Code). Gerado uma vez e
# preservado do .env.
WHATSAPP_SERVICE_TOKEN="${WHATSAPP_SERVICE_TOKEN:-}"
# Chave da porta do Fuse Control (painel do dono). So existe no .env do servidor,
# que este script reescreve a cada deploy: por isso e lida daqui antes.
FUSE_ADMIN_KEY="${FUSE_ADMIN_KEY:-}"
if [[ -z "$FUSE_ADMIN_KEY" && -f "${APP_DIR:-.}/.env" ]]; then
  FUSE_ADMIN_KEY="$(sed -n 's/^FUSE_ADMIN_KEY=//p' "${APP_DIR:-.}/.env" | head -n 1)"
fi
# Chave do painel de campanhas (cadastro pelo site e primeiro pagamento). Tambem
# so existe no .env do servidor.
SALES_PANEL_KEY="${SALES_PANEL_KEY:-}"
if [[ -z "$SALES_PANEL_KEY" && -f "${APP_DIR:-.}/.env" ]]; then
  SALES_PANEL_KEY="$(sed -n 's/^SALES_PANEL_KEY=//p' "${APP_DIR:-.}/.env" | head -n 1)"
fi
DOCKER_CLEANUP_ENABLED="${DOCKER_CLEANUP_ENABLED:-true}"
DOCKER_CLEANUP_PROJECT_CONTAINERS="${DOCKER_CLEANUP_PROJECT_CONTAINERS:-true}"
DOCKER_CLEANUP_DANGLING_IMAGES="${DOCKER_CLEANUP_DANGLING_IMAGES:-true}"
DOCKER_CLEANUP_BUILD_CACHE="${DOCKER_CLEANUP_BUILD_CACHE:-true}"
BUILD_AGENT_INSTALLER="${BUILD_AGENT_INSTALLER:-false}"

log() {
  printf '\n[%s] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*"
}

compose() {
  docker compose --project-name "$PROJECT_NAME" -f "$COMPOSE_FILE" "$@"
}

require_file() {
  local path="$1"
  if [[ ! -f "$path" ]]; then
    echo "ERRO: arquivo obrigatÃ³rio ausente: $path" >&2
    exit 1
  fi
}

require_runtime_images() {
  local image_name
  for image_name in "$MERCADOFLOW_BACKEND_IMAGE" "$MERCADOFLOW_FRONTEND_IMAGE" "$MERCADOFLOW_COLLECTORS_IMAGE" "$MERCADOFLOW_WHATSAPP_IMAGE"; do
    if [[ -z "$image_name" || "$image_name" != ghcr.io/*@sha256:* ]]; then
      echo "ERRO: imagens da aplicacao devem ser referencias imutaveis do GHCR por digest" >&2
      exit 1
    fi
  done
}

ensure_secret_file() {
  local file_path="$1"
  local bytes="$2"
  local label="$3"
  if [[ -f "$file_path" && -s "$file_path" ]]; then
    return
  fi

  log "Gerando ${label}"
  openssl rand -hex "$bytes" > "$file_path"
  chmod 600 "$file_path"
}

resolve_super_admin_password() {
  # Ordem de resolucao: variavel de ambiente -> senha ja gravada no .env do
  # servidor -> geracao automatica. Reaproveitar o .env evita exigir um secret
  # novo no CI e mantem a senha que o super admin e os coletores ja usam: o
  # seeder do backend nunca troca a senha de um usuario existente, entao gerar
  # um valor diferente a cada deploy quebraria o login dos coletores.
  if [[ -n "$SUPER_ADMIN_PASSWORD" ]]; then
    return
  fi

  if [[ -f .env ]]; then
    # Le sem executar o arquivo: o .env tem valores com espacos (ex.: o nome do
    # super admin), que quebrariam um `source`.
    local existing
    existing="$(sed -n 's/^SUPER_ADMIN_PASSWORD=//p' .env | head -n 1)"
    if [[ -n "$existing" ]]; then
      SUPER_ADMIN_PASSWORD="$existing"
      log "Reaproveitando SUPER_ADMIN_PASSWORD ja presente no .env"
      return
    fi
  fi

  SUPER_ADMIN_PASSWORD="$(openssl rand -hex 16)"
  log "SUPER_ADMIN_PASSWORD ausente; gerada uma nova senha para o primeiro seed"
}

resolve_asaas_config() {
  # Secret do CI > valor ja gravado no .env: um deploy sem o
  # secret nao derruba o Pix que ja funcionava.
  if [[ -n "$ASAAS_API_KEY_B64" ]]; then
    ASAAS_API_KEY="$(printf '%s' "$ASAAS_API_KEY_B64" | base64 -d | tr -d '\r\n')"
  elif [[ -f .env ]]; then
    # No .env fica entre aspas simples (o compose nao interpola o $ assim).
    ASAAS_API_KEY="$(sed -n "s/^ASAAS_API_KEY=//p" .env | head -n 1 | sed "s/^'//; s/'\$//")"
  fi

  if [[ "$ASAAS_API_KEY" == *"'"* ]]; then
    log "ASAAS_API_KEY com aspas simples nao e uma chave valida; ignorada"
    ASAAS_API_KEY=""
  fi

  if [[ -z "$ASAAS_API_KEY" ]]; then
    log "Asaas sem chave no deploy; vale a chave do painel do superadmin, se houver"
  elif [[ "$ASAAS_API_KEY" == *aact_hmlg_* ]]; then
    log "Asaas configurado (SANDBOX)"
  else
    log "Asaas configurado (producao)"
  fi
}

resolve_test_users_config() {
  # Mesma precedencia do Asaas: secret do CI > valor ja gravado no .env.
  local key
  for key in TEST_ADMIN_PASSWORD TEST_SUPER_ADMIN_PASSWORD; do
    if [[ -z "${!key}" && -f .env ]]; then
      local existing
      existing="$(sed -n "s/^${key}=//p" .env | head -n 1)"
      if [[ -n "$existing" ]]; then
        printf -v "$key" '%s' "$existing"
      fi
    fi
    if [[ -n "${!key}" ]]; then
      log "${key} presente; conta de teste sera semeada no boot do backend"
    else
      log "${key} ausente; conta de teste correspondente nao sera semeada"
    fi
  done
}

# Preserva (ou gera na primeira vez) a chave mestra de criptografia da IA.
#
# A ordem importa: secret do GitHub > o que ja esta no .env > gerar nova. Gerar
# so acontece quando nao existe nenhuma, porque sobrescrever uma chave em uso
# tornaria as credenciais dos clientes ilegiveis -- eles teriam de recadastrar
# sem entender por que.
resolve_ai_config() {
  if [[ -z "$AI_ENCRYPTION_KEY" && -f .env ]]; then
    local existing
    existing="$(sed -n 's/^AI_ENCRYPTION_KEY=//p' .env | head -n 1)"
    if [[ -n "$existing" ]]; then
      AI_ENCRYPTION_KEY="$existing"
    fi
  fi

  if [[ -z "$AI_ENCRYPTION_KEY" ]]; then
    # tr remove a quebra que o openssl acrescenta: ela entraria no .env e
    # cortaria o valor da variavel no meio.
    AI_ENCRYPTION_KEY="$(openssl rand -base64 48 | tr -d '\n')"
    log "Chave de criptografia de IA gerada (primeira vez); sera preservada nos proximos deploys"
  else
    log "Chave de criptografia de IA preservada"
  fi
}

# Mesmo padrao da chave de IA: secret do GitHub > valor ja no .env > gerar.
# Preservar evita derrubar os coletores a cada deploy (backend e coletores leem
# o mesmo valor do .env, entao trocar nao quebraria, mas nao ha motivo).
resolve_catalog_service_token() {
  if [[ -z "$CATALOG_SERVICE_TOKEN" && -f .env ]]; then
    local existing
    existing="$(sed -n 's/^CATALOG_SERVICE_TOKEN=//p' .env | head -n 1)"
    if [[ -n "$existing" ]]; then
      CATALOG_SERVICE_TOKEN="$existing"
    fi
  fi

  if [[ -z "$CATALOG_SERVICE_TOKEN" ]]; then
    CATALOG_SERVICE_TOKEN="mfcat_$(openssl rand -hex 32)"
    log "Token de servico dos coletores gerado (primeira vez); sera preservado nos proximos deploys"
  else
    log "Token de servico dos coletores preservado"
  fi
}

resolve_whatsapp_service_token() {
  if [[ -z "$WHATSAPP_SERVICE_TOKEN" && -f .env ]]; then
    WHATSAPP_SERVICE_TOKEN="$(sed -n 's/^WHATSAPP_SERVICE_TOKEN=//p' .env | head -n 1)"
  fi
  if [[ -z "$WHATSAPP_SERVICE_TOKEN" ]]; then
    WHATSAPP_SERVICE_TOKEN="mfwa_$(openssl rand -hex 32)"
    log "Token do servico de WhatsApp gerado (primeira vez); sera preservado nos proximos deploys"
  fi
}

ensure_app_role() {
  # A aplicacao conecta com uma role SEM superuser e SEM bypassrls, para que as
  # policies de row-level security sejam de fato avaliadas. Com a role dona do
  # schema o PostgreSQL ignora RLS silenciosamente, e o isolamento entre
  # mercados passa a depender so de cada consulta Java lembrar de filtrar.
  #
  # O Flyway continua com a role dona (FLYWAY_USER), porque migracao precisa de
  # DDL e de escrever em flyway_schema_history.
  ensure_secret_file ".app_role_secret" 24 "senha da role de aplicacao"
  local app_password
  app_password="$(< .app_role_secret)"

  log "Garantindo role de aplicacao ${APP_DB_ROLE} (sem bypass de RLS)"
  docker exec -i mercadoflow-postgres psql -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" -v ON_ERROR_STOP=1 -q <<SQL
DO \$\$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${APP_DB_ROLE}') THEN
    EXECUTE format('ALTER ROLE ${APP_DB_ROLE} LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE PASSWORD %L', '${app_password}');
  ELSE
    EXECUTE format('CREATE ROLE ${APP_DB_ROLE} LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE PASSWORD %L', '${app_password}');
  END IF;
END \$\$;

GRANT USAGE ON SCHEMA public TO ${APP_DB_ROLE};
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${APP_DB_ROLE};
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${APP_DB_ROLE};
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${APP_DB_ROLE};
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO ${APP_DB_ROLE};
-- No primeiro deploy o Flyway ainda nao criou a tabela. O GRANT da role
-- precisa acontecer antes do backend, portanto a revogacao so pode ocorrer
-- quando a tabela ja existe.
DO \$\$
BEGIN
  IF to_regclass('public.flyway_schema_history') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON TABLE public.flyway_schema_history FROM ${APP_DB_ROLE}';
  END IF;
END \$\$;
SQL

  # Repetido a cada deploy de proposito: tabela criada por migracao nova so fica
  # acessivel se o GRANT rodar DEPOIS dela, e o ALTER DEFAULT PRIVILEGES acima
  # nao alcanca o que o Flyway acabou de criar nesta mesma execucao.
}

write_env_file() {
  local jwt_secret
  local db_password
  local app_password
  jwt_secret="$(< .jwt_secret)"
  db_password="$(< .db_secret)"
  app_password="$(< .app_role_secret)"

  cat > .env.tmp <<EOF
NODE_ENV=production
COMPOSE_PROJECT_NAME=${PROJECT_NAME}
MERCADOFLOW_BACKEND_IMAGE=${MERCADOFLOW_BACKEND_IMAGE}
MERCADOFLOW_FRONTEND_IMAGE=${MERCADOFLOW_FRONTEND_IMAGE}
MERCADOFLOW_COLLECTORS_IMAGE=${MERCADOFLOW_COLLECTORS_IMAGE}
MERCADOFLOW_WHATSAPP_IMAGE=${MERCADOFLOW_WHATSAPP_IMAGE}
POSTGRES_DB=${POSTGRES_DB}
POSTGRES_USER=${POSTGRES_USER}
POSTGRES_PASSWORD=${db_password}
DATABASE_URL=jdbc:postgresql://mercadoflow-postgres:5432/${POSTGRES_DB}
DATABASE_USER=${APP_DB_ROLE}
DATABASE_PASSWORD=${app_password}
FLYWAY_USER=${POSTGRES_USER}
FLYWAY_PASSWORD=${db_password}
JWT_SECRET=${jwt_secret}
CORS_ORIGIN=https://mercadoflow.com,https://www.mercadoflow.com
VITE_API_URL=https://mercadoflow.com/api
APP_PUBLIC_BASE_URL=https://mercadoflow.com
SUPER_ADMIN_EMAIL=${SUPER_ADMIN_EMAIL}
SUPER_ADMIN_PASSWORD=${SUPER_ADMIN_PASSWORD}
SUPER_ADMIN_NAME=${SUPER_ADMIN_NAME}
CATALOG_HARVESTER_INTERVAL_MINUTES=${CATALOG_HARVESTER_INTERVAL_MINUTES}
BARCODE_ENRICH_INTERVAL_MINUTES=${BARCODE_ENRICH_INTERVAL_MINUTES}
CATALOG_IMAGE_REPAIR_ENABLED=${CATALOG_IMAGE_REPAIR_ENABLED}
CATALOG_IMAGE_REPAIR_INITIAL_DELAY_MS=${CATALOG_IMAGE_REPAIR_INITIAL_DELAY_MS}
CATALOG_IMAGE_REPAIR_FIXED_DELAY_MS=${CATALOG_IMAGE_REPAIR_FIXED_DELAY_MS}
CATALOG_IMAGE_REPAIR_BATCH_SIZE=${CATALOG_IMAGE_REPAIR_BATCH_SIZE}
CATALOG_IMAGE_REPAIR_MAX_ITEMS_PER_RUN=${CATALOG_IMAGE_REPAIR_MAX_ITEMS_PER_RUN}
CATALOG_IMAGE_REPAIR_PROVIDER=${CATALOG_IMAGE_REPAIR_PROVIDER}
ASAAS_API_KEY='${ASAAS_API_KEY}'
TEST_ADMIN_PASSWORD=${TEST_ADMIN_PASSWORD}
TEST_SUPER_ADMIN_PASSWORD=${TEST_SUPER_ADMIN_PASSWORD}
AI_ENCRYPTION_KEY=${AI_ENCRYPTION_KEY}
CATALOG_SERVICE_TOKEN=${CATALOG_SERVICE_TOKEN}
WHATSAPP_SERVICE_TOKEN=${WHATSAPP_SERVICE_TOKEN}
FUSE_ADMIN_KEY=${FUSE_ADMIN_KEY}
SALES_PANEL_KEY=${SALES_PANEL_KEY}
MERCADOFLOW_POSTGRES_VOLUME=${POSTGRES_VOLUME_NAME}
BUILD_TIMESTAMP=$(date +%s)
EOF

  [[ ! -f .env ]] || cp -p .env .env.previous
  mv .env.tmp .env
  chmod 600 .env
}

resume_webp_conversion() {
  # O deploy recria o coletor e mata a conversao das fotos para WebP (iniciada
  # em 07/10/2026, ~3 dias). Enquanto restar JPG, retoma de onde parou: o
  # script pula o que ja virou WebP e apaga o original so depois de conferir.
  # Chamada no fim do deploy: o coletor so sobe depois do backend saudavel.
  if [[ -z "$(find "${APP_DIR}/data/catalog/images/products" -maxdepth 1 -name '*.jpg' -print -quit 2>/dev/null)" ]]; then
    return 0
  fi
  local tentativa
  for tentativa in $(seq 1 24); do
    if [[ "$(docker inspect -f '{{.State.Running}}' mercadoflow-catalog-harvester 2>/dev/null || true)" == "true" ]]; then
      if docker exec -d mercadoflow-catalog-harvester sh -c \
        "nice -n 15 python /workspace/scripts/catalog/convert_images_webp.py --delete-originals >> /workspace/data/catalog/runs/webp-convert.log 2>&1"; then
        log "Conversao das fotos para WebP retomada"
        return 0
      fi
    fi
    sleep 5
  done
  log "WARN: nao foi possivel retomar a conversao das fotos (coletor nao subiu em 2 min)"
  return 0
}

prune_backups() {
  # Guarda só o backup de deploy mais recente (21/12/2026, pedido do dono): o
  # disco da VPS compartilhada chegou a 99%. Antes eram 7 diários + 4 semanais.
  # Só é chamada depois de um backup novo validado (ou reaproveitado), então
  # o mais recente pelo carimbo do nome (backup_AAAAMMDD_HHMMSS) é o bom.
  local f primeiro=1
  while IFS= read -r f; do
    [[ -f "$f" ]] || continue
    if (( primeiro )); then primeiro=0; continue; fi
    rm -f "$f"
  done < <(ls -1 "${APP_DIR}"/backups/backup_*.dump 2>/dev/null | sort -r)
}

backup_database() {
  local container_name="mercadoflow-postgres"
  if ! docker ps --format '{{.Names}}' | grep -qx "$container_name"; then
    log "PostgreSQL ainda não está rodando; backup será pulado neste ciclo"
    return
  fi

  mkdir -p "${APP_DIR}/backups"

  # Um dump deste banco leva ~11 min (1 GB, VPS com bastante steal time).
  # Se ja existe um backup validado de menos de BACKUP_MAX_AGE_MIN minutos,
  # reaproveita: em deploys seguidos (corrigir e reenviar) refazer o dump
  # so consome I/O e empurra o build para fora da janela do workflow.
  local max_age="${BACKUP_MAX_AGE_MIN:-45}"
  local recente
  recente="$(find "${APP_DIR}/backups" -maxdepth 1 -name "backup_*.dump" -mmin "-${max_age}" -size +1k 2>/dev/null | sort | tail -n 1)"
  if [[ -n "$recente" ]]; then
    log "Backup recente reaproveitado: $(basename "$recente") (< ${max_age} min)"
    prune_backups
    return
  fi

  local backup_file="${APP_DIR}/backups/backup_$(date +%Y%m%d_%H%M%S).dump"
  local container_dump="/tmp/pdv2cloud_backup.dump"

  # Backup enxuto (31/10/2026): o dump completo passou de ~5 para 46-69 min
  # (VPS com 50% de steal) e estourava os 40 min do job, cancelando o deploy.
  # product_enrichments (catalogo coletado das lojas, ~78% do banco) entra so
  # com a estrutura; os dados dela ficam no backup diario completo das 03:00
  # (deploy/backup-daily.sh). Todo o resto (lojas, vendas, notas, planos)
  # continua com copia fresca antes das migrations. zstd:3 em vez de :6 pela
  # CPU escassa; o arquivo fica pouco maior.
  log "Gerando backup enxuto (zstd, sem os dados de product_enrichments) do PostgreSQL"
  if docker exec "$container_name" sh -lc "pg_dump -Fc -Z zstd:3 --exclude-table-data=product_enrichments -U '${POSTGRES_USER}' -d '${POSTGRES_DB}' -f '${container_dump}'" \
    && docker exec "$container_name" sh -lc "pg_restore -l '${container_dump}' >/dev/null"; then
    docker cp "${container_name}:${container_dump}" "$backup_file"
    docker exec "$container_name" rm -f "${container_dump}" >/dev/null 2>&1 || true
    if [[ -s "$backup_file" ]]; then
      log "Backup salvo em $backup_file"
      prune_backups
      return
    fi
  fi

  docker exec "$container_name" rm -f "${container_dump}" >/dev/null 2>&1 || true
  rm -f "$backup_file"
  log "WARN: backup não pôde ser concluído"
}

ensure_catalog_volume() {
  if docker volume inspect "${POSTGRES_VOLUME_NAME}" >/dev/null 2>&1; then
    log "Volume do catÃ¡logo jÃ¡ existe: ${POSTGRES_VOLUME_NAME}"
    return
  fi

  log "Criando volume persistente do PostgreSQL: ${POSTGRES_VOLUME_NAME}"
  docker volume create "${POSTGRES_VOLUME_NAME}" >/dev/null
}

# O "compose up" pode terminar deixando servico em "Created": quando um
# depends_on/service_healthy nao e satisfeito, o compose cria o container e
# desiste de inicia-lo. Foi o que aconteceu em 14/09 — frontend, cron, nginx e
# os coletores ficaram criados e nunca iniciados, o site respondeu 502 por
# horas, e o deploy nao acusou nada: wait_for_health testa /health, que o nginx
# do host serve direto do backend, sem passar pelo container do frontend.
#
# Aqui a falha deixa de ser silenciosa. So faz sentido rodar DEPOIS do
# wait_for_health, quando o backend ja esta saudavel e os dependentes ja
# deveriam ter subido.
verificar_containers_parados() {
  local esperados=(
    mercadoflow-postgres
    mercadoflow-backend
    mercadoflow-frontend
    mercadoflow-cron
    mercadoflow-nginx
    mercadoflow-catalog-harvester
    mercadoflow-barcode-enricher
  )
  local parados=()
  local nome estado

  # Os dependentes so sobem com o backend saudavel. Numa VPS com 50-63% de
  # steal time o boot medido foi de 501 s, entao esperar ate 12 min aqui e o
  # que evita declarar falha num backend que ainda esta subindo normalmente.
  local esperas=0
  while (( esperas < 72 )); do
    [[ "$(docker inspect mercadoflow-backend --format '{{.State.Health.Status}}' 2>/dev/null)" == "healthy" ]] && break
    (( esperas % 12 == 0 )) && log "Aguardando backend ficar saudavel ($(( esperas * 10 ))s)"
    sleep 10
    ((esperas++))
  done

  for nome in "${esperados[@]}"; do
    estado="$(docker inspect "$nome" --format '{{.State.Status}}' 2>/dev/null || echo ausente)"
    if [[ "$estado" != "running" ]]; then
      parados+=("${nome} (${estado})")
      # Uma tentativa de subir: em "Created" o container esta pronto, so nao foi
      # iniciado porque o compose desistiu de esperar a dependencia.
      if [[ "$estado" == "created" || "$estado" == "exited" ]]; then
        log "Container ${nome} em '${estado}'; tentando iniciar"
        docker start "$nome" >/dev/null 2>&1 || true
      fi
    fi
  done

  if (( ${#parados[@]} == 0 )); then
    log "Todos os containers essenciais estao em execucao"
    return
  fi

  sleep 10

  local ainda=()
  for nome in "${esperados[@]}"; do
    estado="$(docker inspect "$nome" --format '{{.State.Status}}' 2>/dev/null || echo ausente)"
    [[ "$estado" != "running" ]] && ainda+=("${nome} (${estado})")
  done

  if (( ${#ainda[@]} > 0 )); then
    echo "ERRO: containers essenciais fora de execucao apos o deploy:" >&2
    printf '  - %s
' "${ainda[@]}" >&2
    compose ps || true
    return 1
  fi

  log "Containers recuperados: ${parados[*]}"
}

wait_for_health() {
  local attempt=1
  while (( attempt <= HEALTH_ATTEMPTS )); do
    if curl -fsS "$HEALTH_URL" >/dev/null 2>&1; then
      log "Health check OK em $HEALTH_URL"
      return
    fi

    log "Health check pendente (${attempt}/${HEALTH_ATTEMPTS}); aguardando ${HEALTH_SLEEP_SECONDS}s"
    if (( attempt % 4 == 0 )); then
      docker logs mercadoflow-backend --tail=40 || true
    fi
    sleep "$HEALTH_SLEEP_SECONDS"
    ((attempt++))
  done

  echo "ERRO: aplicaÃ§Ã£o nÃ£o ficou saudÃ¡vel apÃ³s o deploy" >&2
  compose ps || true
  compose logs --tail=120 || true
  return 1
}

# Chamada quando a versao nova sobe e nao fica saudavel. Sem isto, a quebrada
# ficava no ar ate o proximo deploy. Reaproveita o .env novo (segredos e
# configuracao) e troca so as tres imagens pelas do .env.previous (a do WhatsApp
# segue a nova: uma falha dela nao derruba o site), que guarda as
# do deploy anterior. Flyway nao e desfeito: as migrations precisam seguir
# compativeis com a versao anterior (o Flyway ignora as "futuras" por padrao).
restore_previous_images() {
  local anterior=.env.previous
  [[ -f "$anterior" ]] || { log "Sem .env.previous: nao ha versao anterior para religar"; return 1; }

  local prev_backend prev_frontend prev_collectors
  prev_backend="$(awk -F= '$1=="MERCADOFLOW_BACKEND_IMAGE"{sub(/^[^=]*=/,"");print;exit}' "$anterior")"
  prev_frontend="$(awk -F= '$1=="MERCADOFLOW_FRONTEND_IMAGE"{sub(/^[^=]*=/,"");print;exit}' "$anterior")"
  prev_collectors="$(awk -F= '$1=="MERCADOFLOW_COLLECTORS_IMAGE"{sub(/^[^=]*=/,"");print;exit}' "$anterior")"

  if [[ -z "$prev_backend" || -z "$prev_frontend" || -z "$prev_collectors" ]]; then
    log "O .env.previous nao tem as tres imagens: nao ha versao anterior para religar"
    return 1
  fi
  if [[ "$prev_backend" == "$MERCADOFLOW_BACKEND_IMAGE" && "$prev_frontend" == "$MERCADOFLOW_FRONTEND_IMAGE" \
        && "$prev_collectors" == "$MERCADOFLOW_COLLECTORS_IMAGE" ]]; then
    log "A versao anterior usa as mesmas imagens: nada a religar"
    return 1
  fi

  log "Religando a versao anterior: $prev_backend"
  docker pull "$prev_backend" >/dev/null 2>&1 || true
  docker pull "$prev_frontend" >/dev/null 2>&1 || true
  docker pull "$prev_collectors" >/dev/null 2>&1 || true

  MERCADOFLOW_BACKEND_IMAGE="$prev_backend"
  MERCADOFLOW_FRONTEND_IMAGE="$prev_frontend"
  MERCADOFLOW_COLLECTORS_IMAGE="$prev_collectors"
  export MERCADOFLOW_BACKEND_IMAGE MERCADOFLOW_FRONTEND_IMAGE MERCADOFLOW_COLLECTORS_IMAGE

  compose up -d --force-recreate --remove-orphans "${APP_SERVICES[@]}" || return 1

  local attempt=1
  while (( attempt <= HEALTH_ATTEMPTS )); do
    if curl -fsS "$HEALTH_URL" >/dev/null 2>&1; then
      # O .env passa a apontar as imagens que estao no ar, para que um
      # `compose up` manual depois nao volte para a versao quebrada.
      sed -i \
        -e "s|^MERCADOFLOW_BACKEND_IMAGE=.*|MERCADOFLOW_BACKEND_IMAGE=${prev_backend}|" \
        -e "s|^MERCADOFLOW_FRONTEND_IMAGE=.*|MERCADOFLOW_FRONTEND_IMAGE=${prev_frontend}|" \
        -e "s|^MERCADOFLOW_COLLECTORS_IMAGE=.*|MERCADOFLOW_COLLECTORS_IMAGE=${prev_collectors}|" \
        .env
      log "Versao anterior de volta ao ar ($prev_backend)"
      return 0
    fi
    sleep "$HEALTH_SLEEP_SECONDS"
    ((attempt++))
  done

  log "A versao anterior tambem nao ficou saudavel"
  return 1
}

cleanup_project_containers() {
  local statuses=(created exited dead)
  local status

  for status in "${statuses[@]}"; do
    docker ps -aq \
      --filter "label=com.docker.compose.project=${PROJECT_NAME}" \
      --filter "status=${status}" | xargs -r docker rm -f >/dev/null
  done
}

cleanup_docker_artifacts() {
  if [[ "${DOCKER_CLEANUP_ENABLED}" != "true" ]]; then
    log "Limpeza Docker desabilitada por configuraÃ§Ã£o"
    return
  fi

  log "Limpando artefatos Docker descartÃ¡veis sem tocar em volumes"

  if [[ "${DOCKER_CLEANUP_PROJECT_CONTAINERS}" == "true" ]]; then
    cleanup_project_containers || log "WARN: nÃ£o foi possÃ­vel remover containers descartÃ¡veis do projeto"
  fi

  if [[ "${DOCKER_CLEANUP_DANGLING_IMAGES}" == "true" ]]; then
    docker image prune -f >/dev/null || log "WARN: nÃ£o foi possÃ­vel limpar imagens dangling"
  fi

  if [[ "${DOCKER_CLEANUP_BUILD_CACHE}" == "true" ]]; then
    # Guarda 2 GB de cache em vez de apagar tudo com -af: sem isso o deploy
    # seguinte recompila as dependencias Maven do zero e estoura a janela do
    # workflow. Ha 63 GB livres, entao reter 2 GB e barato.
    #
    # A flag mudou de nome: --keep-storage saiu no Docker 28 e virou
    # --reserved-space. A VPS roda 28.3.3; o fallback cobre hosts antigos.
    if docker builder prune -f --reserved-space 2GB >/dev/null 2>&1; then
      :
    elif docker builder prune -f --keep-storage 2GB >/dev/null 2>&1; then
      :
    else
      log "WARN: nao foi possivel limpar cache de build Docker"
    fi
  fi
}

report_disk_usage() {
  log "Uso atual de disco"
  df -h / || true
  docker system df || true
}

build_agent_installer() {
  local script_path="${APP_DIR}/pdv2cloud-agent/scripts/build-installer-vps.sh"
  if [[ ! -f "$script_path" ]]; then
    log "Script de build do instalador nÃ£o encontrado; mantendo artefato atual"
    return
  fi

  log "Atualizando instalador do agente desktop"
  chmod +x "$script_path"
  "$script_path"
}

ensure_host_nginx_proxy() {
  if ! command -v nginx >/dev/null 2>&1; then
    log "Nginx do host nÃ£o encontrado; mantendo apenas o Nginx containerizado"
    return
  fi

  local config_path="/etc/nginx/sites-available/mercadoflow.conf"
  local cert_dir="/etc/letsencrypt/live/mercadoflow.com"
  local fullchain="${cert_dir}/fullchain.pem"
  local privkey="${cert_dir}/privkey.pem"

  # Guarda a config atual: se a nova nao passar no nginx -t, ela e restaurada
  # e o Nginx do host (compartilhado com outras aplicacoes) nao fica com um
  # arquivo invalido no disco esperando o proximo reload de terceiros.
  local backup_path=""
  if [[ -f "$config_path" ]]; then
    backup_path="$(mktemp)"
    cp -p "$config_path" "$backup_path"
  fi

  if [[ -f "$fullchain" && -f "$privkey" ]]; then
    cat > "$config_path" <<EOF
# Keep-alive ate o proxy da stack: sem ele cada requisicao abria um TCP novo
# ate a porta 3300 (e o docker-proxy). A aplicacao nao usa WebSocket, entao nao
# ha motivo para forcar "Connection: upgrade" em toda requisicao.
upstream mercadoflow_stack_proxy {
    server 127.0.0.1:3300;
    keepalive 16;
}

server {
    listen 80;
    listen [::]:80;
    server_name mercadoflow.com www.mercadoflow.com;
    return 301 https://\$host\$request_uri;
}

server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name mercadoflow.com www.mercadoflow.com;

    ssl_certificate ${fullchain};
    ssl_certificate_key ${privkey};

    access_log /var/log/nginx/mercadoflow-access.log;
    error_log /var/log/nginx/mercadoflow-error.log;

    client_max_body_size 50M;
    client_body_timeout 600s;

    location / {
        proxy_pass http://mercadoflow_stack_proxy;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_connect_timeout 300s;
        proxy_send_timeout 300s;
        proxy_read_timeout 300s;
    }

    location /health {
        proxy_pass http://mercadoflow_stack_proxy/health;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host \$host;
        access_log off;
    }
}
EOF
  else
    cat > "$config_path" <<'EOF'
upstream mercadoflow_stack_proxy {
    server 127.0.0.1:3300;
    keepalive 16;
}

server {
    listen 80;
    listen [::]:80;
    server_name mercadoflow.com www.mercadoflow.com;

    access_log /var/log/nginx/mercadoflow-access.log;
    error_log /var/log/nginx/mercadoflow-error.log;

    client_max_body_size 50M;
    client_body_timeout 600s;

    location / {
        proxy_pass http://mercadoflow_stack_proxy;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /health {
        proxy_pass http://mercadoflow_stack_proxy/health;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host $host;
        access_log off;
    }
}
EOF
    log "WARN: certificados SSL nÃ£o encontrados; Nginx do host ficarÃ¡ em HTTP atÃ© o certbot ser configurado"
  fi

  ln -sfn "$config_path" /etc/nginx/sites-enabled/mercadoflow.conf
  rm -f /etc/nginx/sites-enabled/default

  log "Validando e recarregando Nginx do host"
  if ! nginx -t; then
    if [[ -n "$backup_path" ]]; then
      log "ERRO: nova config do Nginx do host invalida; restaurando a anterior"
      cp -p "$backup_path" "$config_path"
      rm -f "$backup_path"
    else
      log "ERRO: config do Nginx do host invalida; removendo a config nova"
      rm -f /etc/nginx/sites-enabled/mercadoflow.conf "$config_path"
    fi
    return 1
  fi
  if [[ -n "$backup_path" ]]; then
    rm -f "$backup_path"
  fi
  systemctl reload nginx
}

main() {
  cd "$APP_DIR"

  log "Validando estrutura do projeto"
  require_file "$COMPOSE_FILE"
  require_file "deploy/nginx.vps.conf"
  require_runtime_images

  mkdir -p data/catalog/images
  mkdir -p data/catalog/runs
  mkdir -p data/archive

  ensure_secret_file ".jwt_secret" 64 "JWT secret"
  ensure_secret_file ".db_secret" 16 "senha do PostgreSQL"
  ensure_secret_file ".app_role_secret" 24 "senha da role de aplicacao"
  resolve_super_admin_password
  resolve_asaas_config
  resolve_test_users_config
  resolve_ai_config
  resolve_catalog_service_token
  resolve_whatsapp_service_token
  write_env_file

  log "Validando docker compose"
  compose config -q

  ensure_catalog_volume

  log "Preservando volumes existentes"
  docker volume ls --format '{{.Name}}' | grep "${POSTGRES_VOLUME_NAME}" || true

  backup_database

  log "Atualizando imagens base"
  docker pull postgres:16-alpine
  docker pull nginx:alpine

  if [[ "$BUILD_AGENT_INSTALLER" == "true" ]]; then
    build_agent_installer
  else
    log "Build do instalador desabilitado no deploy; mantendo artefato existente"
  fi

  log "Baixando imagens imutaveis publicadas pelo GitHub Actions"
  docker pull "$MERCADOFLOW_BACKEND_IMAGE"
  docker pull "$MERCADOFLOW_FRONTEND_IMAGE"
  docker pull "$MERCADOFLOW_COLLECTORS_IMAGE"
  docker pull "$MERCADOFLOW_WHATSAPP_IMAGE"

  # O banco sobe sozinho primeiro: a role de aplicacao precisa existir ANTES de
  # o backend tentar conectar com ela, senao o boot falha com autenticacao
  # recusada. O compose ja tem depends_on por saude, mas quem cria a role e este
  # script, entao a ordem tem de ser explicita aqui.
  log "Subindo PostgreSQL antes da aplicacao"
  compose up -d mercadoflow-postgres
  local tentativa=0
  until docker exec mercadoflow-postgres pg_isready -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" >/dev/null 2>&1; do
    tentativa=$((tentativa + 1))
    if [[ $tentativa -ge 60 ]]; then
      log "ERRO: PostgreSQL nao respondeu em 120s"
      exit 1
    fi
    sleep 2
  done
  ensure_app_role

  log "Aplicando atualizaÃ§Ã£o sem remover volumes"
  # Com "depends_on: service_healthy", um backend que nao fica saudavel faz o
  # proprio up devolver erro. Com set -e o script saia aqui, sem passar pela
  # recuperacao abaixo nem voltar para as imagens anteriores.
  if ! compose up -d --force-recreate --remove-orphans "${APP_SERVICES[@]}"; then
    log "O compose up devolveu erro; conferindo os containers antes de decidir"
  fi

  log "Status dos containers apÃ³s atualizaÃ§Ã£o"
  compose ps || true

  # ANTES do wait_for_health, nao depois. Quem publica a porta 3300 e o
  # container mercadoflow-nginx, e ele depende de "backend: service_healthy" +
  # "frontend: service_started". Se o compose desistir e deixa-lo em "Created",
  # nada escuta na 3300 e o wait_for_health esgota o timeout e mata o deploy —
  # sem nunca chegar na recuperacao, se ela viesse depois. A dependencia e
  # circular: o health check testa a porta que so existe se os containers
  # subiram.
  local nova_no_ar=0
  if verificar_containers_parados; then
    ensure_host_nginx_proxy
    wait_for_health && nova_no_ar=1
  fi

  if (( nova_no_ar == 0 )); then
    if restore_previous_images; then
      echo "ERRO: a versao nova nao ficou saudavel; a anterior voltou ao ar" >&2
    else
      echo "ERRO: a versao nova nao ficou saudavel e nao foi possivel religar a anterior" >&2
    fi
    exit 1
  fi

  # Depois do boot: o Flyway acabou de rodar e pode ter criado tabelas nesta
  # execucao. O GRANT anterior nao as alcanca (ALTER DEFAULT PRIVILEGES so vale
  # para o que for criado a partir dali), entao reaplica para nao deixar a
  # aplicacao sem permissao numa tabela recem-migrada.
  log "Reaplicando permissoes da role de aplicacao pos-migracao"
  docker exec -i mercadoflow-postgres psql -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" -v ON_ERROR_STOP=1 -q <<SQL
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${APP_DB_ROLE};
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${APP_DB_ROLE};
REVOKE ALL ON TABLE flyway_schema_history FROM ${APP_DB_ROLE};
SQL

  resume_webp_conversion
  cleanup_docker_artifacts
  report_disk_usage

  log "Deploy concluÃ­do com volumes preservados"
}

main "$@"
