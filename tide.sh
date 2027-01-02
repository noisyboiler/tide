#!/usr/bin/env bash
# Starts and stops Tide in the background.
# Usage: ./tide.sh start [--seed] | stop [--all] | restart | status | logs
set -euo pipefail

SELF="$0"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_PORT="${BACKEND_PORT:-8001}"
FRONTEND_PORT="${FRONTEND_PORT:-3000}"
RUN="$ROOT/.run"
LOGS="$ROOT/logs"

say()  { printf '\033[1;36m▸ %s\033[0m\n' "$*"; }
ok()   { printf '\033[1;32m✓ %s\033[0m\n' "$*"; }
fail() { printf '\033[1;31m✗ %s\033[0m\n' "$*" >&2; exit 1; }
port_open() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }
running() { [ -f "$RUN/$1.pid" ] && kill -0 "$(cat "$RUN/$1.pid")" 2>/dev/null; }

kill_tree() {
  local kid
  for kid in $(pgrep -P "$1" 2>/dev/null || true); do kill_tree "$kid"; done
  kill "$1" 2>/dev/null || true
}

start_mongo() {
  if port_open 27017; then return; fi
  if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
    if docker ps -a --format '{{.Names}}' | grep -qx tide-mongo; then
      say "Starting MongoDB (Docker container tide-mongo)"; docker start tide-mongo >/dev/null
    else
      say "Creating MongoDB (Docker container tide-mongo)"
      docker run -d --name tide-mongo -p 27017:27017 -v tide-mongo-data:/data/db mongo:7 >/dev/null
    fi
  elif command -v brew >/dev/null 2>&1 && brew list --formula 2>/dev/null | grep -q '^mongodb-community'; then
    say "Starting MongoDB with Homebrew"; brew services start "$(brew list --formula | grep '^mongodb-community' | head -1)" >/dev/null
  else
    fail "MongoDB isn't running. Open Docker Desktop (or install MongoDB), then try again."
  fi
  for _ in $(seq 1 30); do port_open 27017 && return; sleep 1; done
  fail "MongoDB did not start on port 27017."
}

start() {
  [ -x "$ROOT/backend/.venv/bin/uvicorn" ] && [ -d "$ROOT/frontend/node_modules" ] || fail "Tide isn't installed yet. Run: ./install.sh"
  mkdir -p "$RUN" "$LOGS"
  start_mongo

  if running backend; then
    say "Backend already running"
  else
    port_open "$BACKEND_PORT" && fail "Port $BACKEND_PORT is busy. Use: BACKEND_PORT=8002 $SELF start"
    if [ "${1:-}" = "--seed" ]; then
      say "Loading the sample beaches"; (cd "$ROOT/backend" && .venv/bin/python scripts/seed_sample.py)
    fi
    say "Starting the backend on http://localhost:$BACKEND_PORT"
    (cd "$ROOT/backend" && nohup .venv/bin/uvicorn server:app --host 0.0.0.0 --port "$BACKEND_PORT" > "$LOGS/backend.log" 2>&1 & echo $! > "$RUN/backend.pid")
    for _ in $(seq 1 90); do
      running backend || { tail -n 30 "$LOGS/backend.log" >&2; fail "The backend stopped while starting (see above)."; }
      curl -fsS "http://localhost:$BACKEND_PORT/api/health" >/dev/null 2>&1 && break
      sleep 1
    done
    curl -fsS "http://localhost:$BACKEND_PORT/api/health" >/dev/null 2>&1 || fail "The backend didn't become healthy. See logs/backend.log"
    ok "Backend healthy"
  fi

  if running frontend; then
    say "Website already running"
  else
    port_open "$FRONTEND_PORT" && fail "Port $FRONTEND_PORT is busy. Use: FRONTEND_PORT=3001 $SELF start"
    echo "REACT_APP_BACKEND_URL=http://localhost:$BACKEND_PORT" > "$ROOT/frontend/.env.local"
    say "Starting the website on http://localhost:$FRONTEND_PORT (about a minute)"
    (cd "$ROOT/frontend" && PORT="$FRONTEND_PORT" BROWSER=none nohup yarn start > "$LOGS/frontend.log" 2>&1 & echo $! > "$RUN/frontend.pid")
    for _ in $(seq 1 180); do
      running frontend || { tail -n 30 "$LOGS/frontend.log" >&2; fail "The website stopped while starting (see above)."; }
      port_open "$FRONTEND_PORT" && break
      sleep 1
    done
    port_open "$FRONTEND_PORT" || fail "The website didn't start. See logs/frontend.log"
  fi
  ok "Tide is running: http://localhost:$FRONTEND_PORT   (API: http://localhost:$BACKEND_PORT/docs)"
  echo "   Stop it with: $SELF stop"
}

stop_one() {
  if running "$1"; then
    say "Stopping $1"; kill_tree "$(cat "$RUN/$1.pid")"
  fi
  rm -f "$RUN/$1.pid"
}

stop() {
  stop_one frontend
  stop_one backend
  if [ "${1:-}" = "--all" ] && command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}}' 2>/dev/null | grep -qx tide-mongo; then
    say "Stopping MongoDB (your data is kept)"; docker stop tide-mongo >/dev/null
  fi
  ok "Tide is stopped"
}

status() {
  if port_open 27017; then ok "MongoDB     running on 27017"; else echo "✗ MongoDB     stopped"; fi
  if running backend; then ok "Backend     running on $BACKEND_PORT — $(curl -s -m 5 "http://localhost:$BACKEND_PORT/api/health" || echo 'not answering')"; else echo "✗ Backend     stopped"; fi
  if running frontend; then ok "Website     running on http://localhost:$FRONTEND_PORT"; else echo "✗ Website     stopped"; fi
}

case "${1:-}" in
  start) start "${2:-}" ;;
  stop) stop "${2:-}" ;;
  restart) stop; start ;;
  status) status ;;
  logs) mkdir -p "$LOGS"; touch "$LOGS/backend.log" "$LOGS/frontend.log"; tail -f "$LOGS/backend.log" "$LOGS/frontend.log" ;;
  *) echo "Usage: $SELF start [--seed] | stop [--all] | restart | status | logs"; exit 1 ;;
esac
