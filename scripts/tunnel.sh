#!/usr/bin/env bash
# Publiczny pokaz mTarczy przez Cloudflare Quick Tunnel (instrukcja: setup.md).
#
#   scripts/tunnel.sh start [--build]   Centrala + PWA + tunel; wypisuje publiczny adres HTTPS
#   scripts/tunnel.sh stop              zatrzymuje wszystkie trzy procesy
#   scripts/tunnel.sh status            stan procesów i bieżący adres
#   scripts/tunnel.sh restart [--build]
#   scripts/tunnel.sh snapshot          zapisuje bieżącą bazę jako czysty stan pokazu
#   scripts/tunnel.sh reset             przywraca czysty stan pokazu (restart samej Centrali, adres bez zmian)
#
# Reset przed próbą: Centrala działa z NODE_ENV=production, więc POST /api/admin/demo/reset zwraca 403,
# a Panel Sztabu nie ma przycisku resetu. Raz przygotuj czysty stan (np. aktywowane terminale, zero
# transakcji) i zapisz go: `snapshot`. Przed każdą próbą: `reset`.
#
# Zmienne (opcjonalne): API_PORT (3201), WEB_PORT (4273), MTARCZA_STAFF_TOKEN (domyślnie losowy,
# zapamiętany w .tunnel/token), MTARCZA_DB (domyślnie .tunnel/public.sqlite).
# Stan (PID-y, logi, baza, token, cloudflared) trzymany w .tunnel/ — katalog jest w .gitignore.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STATE="$ROOT/.tunnel"
API_PORT="${API_PORT:-3201}"
WEB_PORT="${WEB_PORT:-4273}"
DB_PATH="${MTARCZA_DB:-$STATE/public.sqlite}"
SNAPSHOT="$DB_PATH.czysta-demo"

log() { printf '\033[1m[tunnel]\033[0m %s\n' "$*"; }
die() { printf '\033[31m[tunnel] %s\033[0m\n' "$*" >&2; exit 1; }

is_running() { [[ -f "$STATE/$1.pid" ]] && kill -0 "$(cat "$STATE/$1.pid")" 2>/dev/null; }
port_busy() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }

wait_http() { # url, sekundy
  for _ in $(seq 1 $(($2 * 4))); do curl -fs -o /dev/null "$1" && return 0; sleep 0.25; done
  return 1
}

check_node() {
  command -v node >/dev/null || die "Brak Node.js (wymagany >= 24)."
  local major
  major="$(node -p 'process.versions.node.split(".")[0]')"
  ((major >= 24)) || die "Node $(node -v) jest za stary: node:sqlite wymaga Node >= 24."
  [[ -d "$ROOT/node_modules" ]] || die "Brak node_modules — uruchom najpierw: npm ci"
}

cloudflared_bin() {
  if command -v cloudflared >/dev/null; then command -v cloudflared; return; fi
  local bin="$STATE/bin/cloudflared" arch
  if [[ ! -x "$bin" ]]; then
    case "$(uname -m)" in
      x86_64) arch=amd64 ;;
      aarch64 | arm64) arch=arm64 ;;
      armv7l) arch=arm ;;
      *) die "Nieobsługiwana architektura $(uname -m): zainstaluj cloudflared ręcznie." ;;
    esac
    [[ "$(uname -s)" == Linux ]] || die "Automatyczne pobieranie tylko na Linuksie: zainstaluj cloudflared (np. brew install cloudflared)."
    log "Pobieram cloudflared ($arch) z oficjalnych wydań Cloudflare na GitHubie…" >&2
    mkdir -p "$STATE/bin"
    curl -fsSL -o "$bin.tmp" "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-$arch"
    chmod +x "$bin.tmp" && mv "$bin.tmp" "$bin"
  fi
  echo "$bin"
}

staff_token() {
  if [[ -n "${MTARCZA_STAFF_TOKEN:-}" ]]; then echo "$MTARCZA_STAFF_TOKEN"; return; fi
  if [[ ! -s "$STATE/token" ]]; then
    head -c 24 /dev/urandom | base64 | tr -d '/+=\n' > "$STATE/token"
    chmod 600 "$STATE/token"
  fi
  cat "$STATE/token"
}

build() {
  log "Buduję core, Centralę i PWA…"
  (cd "$ROOT" && npm run build >"$STATE/build.log" 2>&1) || die "Build nie powiódł się — zobacz $STATE/build.log"
}

start_server() { # token
  log "Centrala na :$API_PORT (baza $DB_PATH)"
  # exec: PID w pliku to sam proces node (stop zabija właściwy proces, nie powłokę-pośrednika).
  (cd "$ROOT/apps/server" &&
    NODE_ENV=production MTARCZA_STAFF_TOKEN="$1" MTARCZA_DB="$DB_PATH" PORT="$API_PORT" \
      exec nohup node dist/index.js) >"$STATE/server.log" 2>&1 &
  echo $! >"$STATE/server.pid"
  wait_http "http://localhost:$API_PORT/api/health" 20
}

stop_server() {
  is_running server || { rm -f "$STATE/server.pid"; return 0; }
  local pid
  pid="$(cat "$STATE/server.pid")"
  kill "$pid" 2>/dev/null || true
  for _ in $(seq 1 40); do kill -0 "$pid" 2>/dev/null || break; sleep 0.25; done
  rm -f "$STATE/server.pid"
}

# Spójna kopia bazy także przy działającej Centrali (WAL): VACUUM INTO przez node:sqlite.
snapshot() {
  [[ -f "$DB_PATH" ]] || die "Brak bazy $DB_PATH — najpierw: $0 start"
  check_node
  rm -f "$SNAPSHOT.tmp"
  node -e 'const { DatabaseSync } = require("node:sqlite");
    const db = new DatabaseSync(process.argv[1]); db.prepare("VACUUM INTO ?").run(process.argv[2]); db.close();' \
    "$DB_PATH" "$SNAPSHOT.tmp" 2>/dev/null || die "Nie udało się skopiować bazy $DB_PATH"
  mv -f "$SNAPSHOT.tmp" "$SNAPSHOT"
  log "Zapisano czysty stan pokazu: $SNAPSHOT"
}

# Przywraca czysty stan: zatrzymuje samą Centralę, podmienia bazę i startuje ją ponownie.
# PWA i tunel działają dalej, więc publiczny adres się nie zmienia.
reset() {
  [[ -f "$SNAPSHOT" ]] || die "Brak czystego stanu $SNAPSHOT — przygotuj bazę i zapisz ją: $0 snapshot"
  [[ -f "$ROOT/apps/server/dist/index.js" ]] || die "Brak zbudowanej Centrali — uruchom: $0 start --build"
  check_node
  local token
  token="$(staff_token)"
  stop_server
  # Zachowujemy bieżący stan na wypadek pomyłki (jedna kopia, nadpisywana przy każdym resecie).
  [[ -f "$DB_PATH" ]] && cp -f "$DB_PATH" "$DB_PATH.przed-resetem"
  rm -f "$DB_PATH" "$DB_PATH-wal" "$DB_PATH-shm"
  cp "$SNAPSHOT" "$DB_PATH"
  start_server "$token" || die "Centrala nie wstała po resecie — zobacz $STATE/server.log"
  log "Przywrócono czysty stan pokazu (poprzednia baza: $DB_PATH.przed-resetem)."
  [[ -s "$STATE/url" ]] && log "Adres bez zmian: $(cat "$STATE/url")"
  log "Na telefonach wyczyść dane strony, żeby terminale nie wysłały starych paragonów."
  return 0
}

start() {
  local rebuild="${1:-}"
  mkdir -p "$STATE"
  check_node
  for p in server preview cloudflared; do
    is_running "$p" && die "Tunel już działa ($p). Użyj: $0 status | stop | restart"
  done
  port_busy "$API_PORT" && die "Port $API_PORT jest zajęty (ustaw inny: API_PORT=…)"
  port_busy "$WEB_PORT" && die "Port $WEB_PORT jest zajęty (ustaw inny: WEB_PORT=…)"

  if [[ "$rebuild" == "--build" || ! -f "$ROOT/apps/server/dist/index.js" || ! -f "$ROOT/apps/pwa/dist/index.html" ]]; then
    build
  fi

  local cf token
  cf="$(cloudflared_bin)"
  token="$(staff_token)"

  # Preview zbudowanej PWA: /api -> Centrala, dopuszczone hosty *.trycloudflare.com.
  cat >"$STATE/vite.tunnel.config.mjs" <<EOF
export default {
  root: "$ROOT/apps/pwa",
  preview: {
    port: $WEB_PORT,
    strictPort: true,
    allowedHosts: [".trycloudflare.com"],
    proxy: { "/api": { target: "http://localhost:$API_PORT", changeOrigin: true } },
  },
};
EOF

  start_server "$token" || { stop; die "Centrala nie wstała — zobacz $STATE/server.log"; }

  log "PWA na :$WEB_PORT"
  (cd "$ROOT/apps/pwa" &&
    exec nohup node "$ROOT/node_modules/vite/bin/vite.js" preview --config "$STATE/vite.tunnel.config.mjs") \
    >"$STATE/preview.log" 2>&1 &
  echo $! >"$STATE/preview.pid"
  wait_http "http://localhost:$WEB_PORT/api/health" 20 || { stop; die "Preview nie wstał — zobacz $STATE/preview.log"; }

  log "Otwieram Cloudflare Quick Tunnel…"
  : >"$STATE/cloudflared.log"
  nohup "$cf" tunnel --no-autoupdate --url "http://localhost:$WEB_PORT" >"$STATE/cloudflared.log" 2>&1 &
  echo $! >"$STATE/cloudflared.pid"

  local url=""
  for _ in $(seq 1 60); do
    url="$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "$STATE/cloudflared.log" | head -1 || true)"
    [[ -n "$url" ]] && break
    sleep 0.5
  done
  [[ -n "$url" ]] || { stop; die "Tunel nie podał adresu — zobacz $STATE/cloudflared.log"; }
  echo "$url" >"$STATE/url"

  # Czekamy na log cloudflared, a NIE odpytujemy adresu: zapytanie DNS przed publikacją rekordu
  # zostaje zapamiętane jako „nie istnieje” (negative cache) i adres „nie działa” na tym komputerze.
  for _ in $(seq 1 60); do
    grep -q "Registered tunnel connection" "$STATE/cloudflared.log" && break
    sleep 0.5
  done
  grep -q "Registered tunnel connection" "$STATE/cloudflared.log" ||
    log "Tunel nie zgłosił połączenia — zobacz $STATE/cloudflared.log"
  log "Gotowe. Nowy adres zaczyna odpowiadać zwykle po 10–30 s."

  cat <<EOF

  Klient (telefon):  $url/
  Terminal:          $url/terminal
  Panel Sztabu:      $url/dashboard
  Kod dostępu:       $token
  Tryb prezentera:   dodaj ?demo=1 do adresu

  Zatrzymanie:       $0 stop
EOF
}

stop() {
  local any=0 pids=()
  for p in cloudflared preview server; do
    if is_running "$p"; then
      pids+=("$(cat "$STATE/$p.pid")")
      kill "${pids[-1]}" 2>/dev/null || true
      any=1
    fi
    rm -f "$STATE/$p.pid"
  done
  # Czekamy na faktyczne zamknięcie (Centrala zamyka bazę), żeby restart nie trafił na zajęty port.
  for pid in "${pids[@]}"; do
    for _ in $(seq 1 40); do kill -0 "$pid" 2>/dev/null || break; sleep 0.25; done
  done
  rm -f "$STATE/url"
  if ((any)); then log "Zatrzymano."; else log "Nic nie działało."; fi
}

status() {
  for p in server preview cloudflared; do
    if is_running "$p"; then log "$p: działa (PID $(cat "$STATE/$p.pid"))"; else log "$p: zatrzymany"; fi
  done
  [[ -s "$STATE/url" ]] && log "Adres: $(cat "$STATE/url")"
  return 0
}

case "${1:-}" in
  start) start "${2:-}" ;;
  stop) stop ;;
  status) status ;;
  restart) stop; start "${2:-}" ;;
  snapshot) snapshot ;;
  reset) reset ;;
  *) echo "Użycie: $0 start [--build] | stop | status | restart [--build] | snapshot | reset" >&2; exit 1 ;;
esac
