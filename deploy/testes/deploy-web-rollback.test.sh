#!/usr/bin/env bash
# Testa a volta automatica para as imagens anteriores do deploy-web.sh, sem
# VPS: docker, curl e sleep sao trocados por stubs no PATH. Tira do script so as
# funcoes envolvidas (o main precisa de root, segredos e da VPS de verdade).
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

# Funcoes e a lista de servicos, copiadas do script como estao.
awk '
  /^APP_SERVICES=\(/ { copia = 1 }
  /^(log|compose|wait_for_health|restore_previous_images)\(\) \{/ { copia = 1 }
  copia { print }
  copia && (/^\}$/ || /^\)$/) { copia = 0 }
' "$SCRIPT" </dev/null > "$TMP/funcoes.sh"

mkdir -p "$TMP/bin"
# docker: grava cada chamada e, no "compose up", qual imagem do backend subiu.
cat > "$TMP/bin/docker" <<'STUB'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$ESTADO/docker.log"
if [[ "$1" == compose && " $* " == *" up "* ]]; then
  printf '%s\n' "$MERCADOFLOW_BACKEND_IMAGE" > "$ESTADO/no_ar"
  printf '%s %s\n' "$MERCADOFLOW_FRONTEND_IMAGE" "$MERCADOFLOW_COLLECTORS_IMAGE" >> "$ESTADO/no_ar_outros"
fi
exit 0
STUB
# curl: saudavel so quando a imagem no ar esta na lista de saudaveis.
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

# Prepara um diretorio de app como o deploy deixa antes do health check:
# .env com as imagens novas e, se houver, .env.previous com as do deploy anterior.
cenario() {
  local nome="$1" com_anterior="$2" saudaveis="$3"
  DIR="$TMP/$nome"
  mkdir -p "$DIR/estado"
  : > "$DIR/estado/docker.log"
  printf '%s\n' "$NOVA_B" > "$DIR/estado/no_ar"
  printf '%s\n' "$saudaveis" > "$DIR/estado/saudaveis"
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
}

# Roda o mesmo trecho do main: health da nova; se falhar, tenta a anterior.
rodar() {
  (
    cd "$DIR" || exit 99
    export PATH="$TMP/bin:$PATH" ESTADO="$DIR/estado"
    export MERCADOFLOW_BACKEND_IMAGE="$NOVA_B" MERCADOFLOW_FRONTEND_IMAGE="$NOVA_F" \
      MERCADOFLOW_COLLECTORS_IMAGE="$NOVA_C"
    # shellcheck disable=SC2034 # usadas pelas funcoes carregadas abaixo
    PROJECT_NAME=mercadoflow-web COMPOSE_FILE=docker-compose.vps.yml
    # shellcheck disable=SC2034
    HEALTH_URL=http://127.0.0.1:3300/health HEALTH_ATTEMPTS=3 HEALTH_SLEEP_SECONDS=0
    # shellcheck disable=SC1091
    source "$TMP/funcoes.sh"
    if ! wait_for_health; then
      if restore_previous_images; then exit 10; else exit 11; fi
    fi
    exit 0
  ) </dev/null >"$DIR/saida.log" 2>&1
}

confere "o script tem a funcao de volta para a anterior" "grep -q '^restore_previous_images()' '$TMP/funcoes.sh'"
confere "wait_for_health devolve erro em vez de encerrar o script" \
  "awk '/^wait_for_health\\(\\)/,/^\\}/' '$TMP/funcoes.sh' | grep -q 'return 1' && ! awk '/^wait_for_health\\(\\)/,/^\\}/' '$TMP/funcoes.sh' | grep -q 'exit 1'"
confere "o main chama a volta quando o health check falha" \
  "grep -A2 'if ! wait_for_health; then' '$SCRIPT' | grep -q restore_previous_images"

# 1. Nova saudavel: nada de volta.
cenario nova_ok sim "$NOVA_B"
rodar; st=$?
confere "nova saudavel: segue o deploy" "[[ $st -eq 0 ]]"
confere "nova saudavel: nenhum compose up extra" "! grep -q ' up ' '$DIR/estado/docker.log'"

# 2. Nova quebrada, anterior saudavel: religa a anterior e grava no .env.
cenario volta_ok sim "$VELHA_B"
rodar; st=$?
confere "nova quebrada: volta para a anterior e informa" "[[ $st -eq 10 ]]"
confere "nova quebrada: compose up com a imagem anterior do backend" "grep -qxF '$VELHA_B' '$DIR/estado/no_ar'"
confere "nova quebrada: frontend e coletores tambem voltam" "grep -qxF '$VELHA_F $VELHA_C' '$DIR/estado/no_ar_outros'"
confere "nova quebrada: baixa as imagens anteriores" "grep -qF 'pull $VELHA_B' '$DIR/estado/docker.log'"
confere "nova quebrada: o compose up recria os 7 servicos" \
  "grep ' up ' '$DIR/estado/docker.log' | grep -q 'mercadoflow-postgres.*mercadoflow-barcode-enricher'"
confere "nova quebrada: .env aponta as imagens que estao no ar" \
  "grep -qxF 'MERCADOFLOW_BACKEND_IMAGE=$VELHA_B' '$DIR/.env' && grep -qxF 'MERCADOFLOW_FRONTEND_IMAGE=$VELHA_F' '$DIR/.env' && grep -qxF 'MERCADOFLOW_COLLECTORS_IMAGE=$VELHA_C' '$DIR/.env'"
confere "nova quebrada: o resto do .env fica como esta" "grep -qxF 'OUTRA_CONFIG=valor-ficticio' '$DIR/.env'"

# 3. Nova e anterior quebradas: tenta, nao mente sobre o resultado, nao mexe no .env.
cenario as_duas sim ""
rodar; st=$?
confere "as duas quebradas: falha sem dizer que voltou" "[[ $st -eq 11 ]]"
confere "as duas quebradas: tentou a anterior" "grep -qxF '$VELHA_B' '$DIR/estado/no_ar'"
confere "as duas quebradas: .env continua com as imagens novas" "grep -qxF 'MERCADOFLOW_BACKEND_IMAGE=$NOVA_B' '$DIR/.env'"

# 4. Primeiro deploy, sem .env.previous: nao ha para onde voltar.
cenario primeiro nao ""
rodar; st=$?
confere "primeiro deploy: falha sem tentar voltar" "[[ $st -eq 11 ]]"
confere "primeiro deploy: nenhum compose up" "! grep -q ' up ' '$DIR/estado/docker.log'"

# 5. Anterior com as mesmas imagens (redeploy do mesmo commit): nada a religar.
cenario mesmas igual ""
rodar; st=$?
confere "mesmas imagens: falha sem recriar nada" "[[ $st -eq 11 ]] && ! grep -q ' up ' '$DIR/estado/docker.log'"

printf '\n%d de %d verificacoes ok\n' "$((total - falhas))" "$total"
[[ $falhas -eq 0 ]]
