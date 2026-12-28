#!/usr/bin/env bash
# Testa a volta automatica para as imagens anteriores do deploy-web.sh, sem
# VPS: docker, curl e sleep sao trocados por stubs no PATH. Roda as funcoes do
# script e o trecho do main que vai do "compose up" ate a decisao de voltar,
# copiados do proprio script (o main inteiro precisa de root, segredos e VPS).
set -uo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SCRIPT="$RAIZ/deploy/deploy-web.sh"
falhas=0
total=0

ok() { total=$((total + 1)); printf 'ok   %s\n' "$1"; }
falha() { total=$((total + 1)); falhas=$((falhas + 1)); printf 'FALHA %s\n' "$1"; }
confere() { if eval "$2"; then ok "$1"; else falha "$1"; fi; }

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

# Funcoes e lista de servicos, como estao no script.
awk '
  /^APP_SERVICES=\(/ { copia = 1 }
  /^(log|compose|wait_for_health|restore_previous_images|verificar_containers_parados)\(\) \{/ { copia = 1 }
  copia { print }
  copia && (/^\}$/ || /^\)$/) { copia = 0 }
' "$SCRIPT" </dev/null > "$TMP/funcoes.sh"

# Trecho do main: do "if ! compose up" ate o "exit 1" da volta, dentro de uma funcao.
{
  echo 'trecho_main() {'
  awk '
    /^  if ! compose up -d --force-recreate/ { copia = 1 }
    copia { print }
    copia && /^  if \(\( nova_no_ar == 0 \)\); then/ { fim = 1 }
    fim && /^  fi$/ { exit }
  ' "$SCRIPT" </dev/null
  echo '}'
} > "$TMP/trecho.sh"

mkdir -p "$TMP/bin"
# docker: grava as chamadas; "compose up" troca a imagem no ar e falha quando ela
# esta em falha_up (o compose faz isso quando o backend fica unhealthy).
cat > "$TMP/bin/docker" <<'STUB'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$ESTADO/docker.log"
no_ar="$(cat "$ESTADO/no_ar" 2>/dev/null)"
case "$1" in
  compose)
    if [[ " $* " == *" up "* ]]; then
      printf '%s\n' "$MERCADOFLOW_BACKEND_IMAGE" > "$ESTADO/no_ar"
      printf '%s %s\n' "$MERCADOFLOW_FRONTEND_IMAGE" "$MERCADOFLOW_COLLECTORS_IMAGE" >> "$ESTADO/no_ar_outros"
      printf '%s\n' "$MERCADOFLOW_BACKEND_IMAGE" >> "$ESTADO/ups"
      if grep -qxF "$MERCADOFLOW_BACKEND_IMAGE" "$ESTADO/falha_up" 2>/dev/null; then
        echo "dependency failed to start: container mercadoflow-backend is unhealthy" >&2
        exit 1
      fi
    fi ;;
  inspect)
    if [[ "$*" == *Health* ]]; then
      if grep -qxF "$no_ar" "$ESTADO/saudaveis" 2>/dev/null; then echo healthy; else echo unhealthy; fi
    elif grep -qxF "$no_ar" "$ESTADO/parados" 2>/dev/null; then
      echo exited
    else
      echo running
    fi ;;
esac
exit 0
STUB
# curl: /health responde so quando a imagem no ar esta entre as saudaveis.
cat > "$TMP/bin/curl" <<'STUB'
#!/usr/bin/env bash
[[ -f "$ESTADO/no_ar" ]] || exit 7
grep -qxF "$(cat "$ESTADO/no_ar")" "$ESTADO/saudaveis" 2>/dev/null
STUB
printf '#!/usr/bin/env bash\nexit 0\n' > "$TMP/bin/sleep"
chmod +x "$TMP/bin/"*

NOVA_B=ghcr.io/exemplo/mercadoflow-backend@sha256:novo
NOVA_F=ghcr.io/exemplo/mercadoflow-frontend@sha256:novo
NOVA_C=ghcr.io/exemplo/mercadoflow-collectors@sha256:novo
VELHA_B=ghcr.io/exemplo/mercadoflow-backend@sha256:velho
VELHA_F=ghcr.io/exemplo/mercadoflow-frontend@sha256:velho
VELHA_C=ghcr.io/exemplo/mercadoflow-collectors@sha256:velho

# cenario <nome> <anterior: sim|nao|igual> <saudaveis> <falha_up> <parados>
# Prepara o diretorio como o deploy deixa antes do "compose up": .env com as
# imagens novas, .env.previous com as do deploy anterior e a anterior no ar.
cenario() {
  local nome="$1" com_anterior="$2"
  DIR="$TMP/$nome"
  mkdir -p "$DIR/estado"
  : > "$DIR/estado/docker.log"
  : > "$DIR/estado/ups"
  printf '%s\n' "$VELHA_B" > "$DIR/estado/no_ar"
  printf '%s\n' "$3" | tr ' ' '\n' > "$DIR/estado/saudaveis"
  printf '%s\n' "$4" | tr ' ' '\n' > "$DIR/estado/falha_up"
  printf '%s\n' "$5" | tr ' ' '\n' > "$DIR/estado/parados"
  {
    echo "OUTRA_CONFIG=valor-ficticio"
    echo "MERCADOFLOW_BACKEND_IMAGE=$NOVA_B"
    echo "MERCADOFLOW_FRONTEND_IMAGE=$NOVA_F"
    echo "MERCADOFLOW_COLLECTORS_IMAGE=$NOVA_C"
  } > "$DIR/.env"
  case "$com_anterior" in
    sim)
      {
        echo "OUTRA_CONFIG=valor-ficticio"
        echo "MERCADOFLOW_BACKEND_IMAGE=$VELHA_B"
        echo "MERCADOFLOW_FRONTEND_IMAGE=$VELHA_F"
        echo "MERCADOFLOW_COLLECTORS_IMAGE=$VELHA_C"
      } > "$DIR/.env.previous" ;;
    igual) cp "$DIR/.env" "$DIR/.env.previous" ;;
  esac
  (
    cd "$DIR" || exit 99
    export PATH="$TMP/bin:$PATH" ESTADO="$DIR/estado"
    export MERCADOFLOW_BACKEND_IMAGE="$NOVA_B" MERCADOFLOW_FRONTEND_IMAGE="$NOVA_F" \
      MERCADOFLOW_COLLECTORS_IMAGE="$NOVA_C"
    # shellcheck disable=SC2034 # usadas pelas funcoes carregadas abaixo
    PROJECT_NAME=mercadoflow-web COMPOSE_FILE=docker-compose.vps.yml
    # shellcheck disable=SC2034
    HEALTH_URL=http://127.0.0.1:3300/health HEALTH_ATTEMPTS=3 HEALTH_SLEEP_SECONDS=0
    # shellcheck disable=SC2317 # chamada pelo trecho do main
    ensure_host_nginx_proxy() { :; }
    set -Eeuo pipefail
    # shellcheck disable=SC1091
    source "$TMP/funcoes.sh"
    # shellcheck disable=SC1091
    source "$TMP/trecho.sh"
    trecho_main
    exit 0
  ) </dev/null >"$DIR/saida.log" 2>&1
  ST=$?
}

ups() { tr '\n' ' ' < "$DIR/estado/ups" | sed 's/ $//'; }
voltou() { grep -q 'a anterior voltou ao ar' "$DIR/saida.log"; }
nao_voltou() { grep -q 'nao foi possivel religar a anterior' "$DIR/saida.log"; }

confere "o trecho do main foi encontrado no script" \
  "grep -q 'restore_previous_images' '$TMP/trecho.sh' && grep -q 'compose up' '$TMP/trecho.sh'"
confere "wait_for_health devolve erro em vez de encerrar o script" \
  "! awk '/^wait_for_health\\(\\)/,/^\\}/' '$TMP/funcoes.sh' | grep -q 'exit 1'"

# 1. Nova saudavel.
cenario nova_ok sim "$NOVA_B" "" ""
confere "nova saudavel: segue o deploy" "[[ $ST -eq 0 ]]"
confere "nova saudavel: um unico compose up" "[[ \"\$(ups)\" == '$NOVA_B' ]]"

# 2. O up passa, mas o /health nao responde.
cenario health_falha sim "$VELHA_B" "" ""
confere "health falha: termina com erro" "[[ $ST -eq 1 ]]"
confere "health falha: sobe a anterior e avisa" "[[ \"\$(ups)\" == '$NOVA_B $VELHA_B' ]] && voltou"
confere "health falha: frontend e coletores tambem voltam" "tail -1 '$DIR/estado/no_ar_outros' | grep -qxF '$VELHA_F $VELHA_C'"
confere "health falha: baixa as imagens anteriores" "grep -qF 'pull $VELHA_B' '$DIR/estado/docker.log'"
confere "health falha: o up da volta recria os servicos, sem o banco" \
  "grep ' up ' '$DIR/estado/docker.log' | tail -1 | grep 'mercadoflow-backend.*mercadoflow-barcode-enricher' | grep -qv 'mercadoflow-postgres'"
confere "health falha: .env aponta as imagens que estao no ar" \
  "grep -qxF 'MERCADOFLOW_BACKEND_IMAGE=$VELHA_B' '$DIR/.env' && grep -qxF 'MERCADOFLOW_FRONTEND_IMAGE=$VELHA_F' '$DIR/.env' && grep -qxF 'MERCADOFLOW_COLLECTORS_IMAGE=$VELHA_C' '$DIR/.env'"
confere "health falha: o resto do .env fica como esta" "grep -qxF 'OUTRA_CONFIG=valor-ficticio' '$DIR/.env'"

# 3. O proprio compose up da nova falha (backend unhealthy).
cenario up_falha sim "$VELHA_B" "$NOVA_B" ""
confere "up falha: termina com erro" "[[ $ST -eq 1 ]]"
confere "up falha: sobe a anterior e avisa" "[[ \"\$(ups)\" == '$NOVA_B $VELHA_B' ]] && voltou"

# 4. Um container essencial continua parado depois da nova subir.
cenario parado sim "$NOVA_B $VELHA_B" "" "$NOVA_B"
confere "container parado: termina com erro" "[[ $ST -eq 1 ]]"
confere "container parado: sobe a anterior e avisa" "[[ \"\$(ups)\" == '$NOVA_B $VELHA_B' ]] && voltou"

# 5. Nova e anterior quebradas.
cenario as_duas sim "" "" ""
confere "as duas quebradas: falha sem dizer que voltou" "[[ $ST -eq 1 ]] && nao_voltou && ! voltou"
confere "as duas quebradas: tentou a anterior" "[[ \"\$(ups)\" == '$NOVA_B $VELHA_B' ]]"
confere "as duas quebradas: .env continua com as imagens novas" "grep -qxF 'MERCADOFLOW_BACKEND_IMAGE=$NOVA_B' '$DIR/.env'"

# 6. Primeiro deploy, sem .env.previous.
cenario primeiro nao "" "" ""
confere "primeiro deploy: falha sem tentar voltar" "[[ $ST -eq 1 ]] && nao_voltou && [[ \"\$(ups)\" == '$NOVA_B' ]]"

# 7. Anterior com as mesmas imagens (redeploy do mesmo commit).
cenario mesmas igual "" "" ""
confere "mesmas imagens: falha sem recriar nada" "[[ $ST -eq 1 ]] && [[ \"\$(ups)\" == '$NOVA_B' ]]"

printf '\n%d de %d verificacoes ok\n' "$((total - falhas))" "$total"
[[ $falhas -eq 0 ]]
