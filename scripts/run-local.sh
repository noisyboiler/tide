#!/usr/bin/env bash
# Runs Tide locally: MongoDB, backend (FastAPI :8001), then the frontend (React :3000).
# Usage: ./scripts/run-local.sh [--seed] [--no-install]
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND_PORT="${BACKEND_PORT:-8001}"
FRONTEND_PORT="${FRONTEND_PORT:-3000}"
EXTRA_INDEX="https://d33sy5i8bnduwe.cloudfront.net/simple/"
SEED=0
INSTALL=1
BACKEND_PID=""

for arg in "$@"; do
  case "$arg" in
    --seed) SEED=1 ;;
    --no-install) INSTALL=0 ;;
    -h|--help) echo "Usage: $0 [--seed] [--no-install]   (env: BACKEND_PORT, FRONTEND_PORT)"; exit 0 ;;
    *) echo "Unknown option: $arg" >&2; exit 1 ;;
  esac
done

say()  { printf '\033[1;36m▸ %s\033[0m\n' "$*"; }
fail() { printf '\033[1;31m✗ %s\033[0m\n' "$*" >&2; exit 1; }
need() { command -v "$1" >/dev/null 2>&1 || fail "$1 is not installed. $2"; }
port_open() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }

cleanup() {
  if [ -n "$BACKEND_PID" ] && kill -0 "$BACKEND_PID" 2>/dev/null; then
    say "Stopping backend (pid $BACKEND_PID)"
    kill "$BACKEND_PID" 2>/dev/null || true
    wait "$BACKEND_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

# 1. Tools
need node "Install Node 18 or 20: https://nodejs.org"
need yarn "Run: npm install --global yarn"
need curl "Install curl with your package manager."
PY=""
for c in python3.11 python3.12 python3; do
  if command -v "$c" >/dev/null 2>&1 && "$c" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 11) else 1)'; then PY="$c"; break; fi
done
[ -n "$PY" ] || fail "Python 3.11 or newer is needed. macOS: brew install python@3.11"

# 2. MongoDB
if port_open 27017; then
  say "MongoDB is already running on port 27017"
elif command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
  if docker ps -a --format '{{.Names}}' | grep -qx tide-mongo; then
    say "Starting the tide-mongo Docker container"; docker start tide-mongo >/dev/null
  else
    say "Creating a MongoDB 7 Docker container (tide-mongo)"
    docker run -d --name tide-mongo -p 27017:27017 -v tide-mongo-data:/data/db mongo:7 >/dev/null
  fi
elif command -v brew >/dev/null 2>&1 && brew list --formula 2>/dev/null | grep -q '^mongodb-community'; then
  say "Starting MongoDB with Homebrew"; brew services start "$(brew list --formula | grep '^mongodb-community' | head -1)" >/dev/null
elif command -v systemctl >/dev/null 2>&1 && systemctl list-unit-files 2>/dev/null | grep -q '^mongod'; then
  say "Starting MongoDB with systemctl"; sudo systemctl start mongod
else
  fail "MongoDB isn't running. Start Docker Desktop, or install MongoDB (see README section 2)."
fi
for _ in $(seq 1 30); do port_open 27017 && break; sleep 1; done
port_open 27017 || fail "MongoDB did not start on port 27017."

# 3. Backend settings and packages
cd "$ROOT/backend"
if [ ! -f .env ]; then
  say "Creating backend/.env with local defaults"
  printf 'MONGO_URL=mongodb://localhost:27017\nDB_NAME=tide\nCORS_ORIGINS=http://localhost:%s\n' "$FRONTEND_PORT" > .env
fi
if [ ! -d .venv ]; then
  say "Creating the Python virtual environment"; "$PY" -m venv .venv
fi
# shellcheck disable=SC1091
source .venv/bin/activate
REQ_HASH="$(cksum requirements.txt | cut -d' ' -f1)"
if [ "$INSTALL" = 1 ] && [ "$(cat .venv/.req-hash 2>/dev/null || true)" != "$REQ_HASH" ]; then
  say "Installing backend packages (first run takes a few minutes)"
  python -m pip install --upgrade pip >/dev/null
  # litellm is pinned by URL in two places; install everything else first, then the AI library pulls it in
  grep -v -E '^(litellm|emergentintegrations)' requirements.txt > .venv/requirements-local.txt
  pip install -r .venv/requirements-local.txt --extra-index-url "$EXTRA_INDEX"
  pip install "$(grep -E '^emergentintegrations' requirements.txt)" --extra-index-url "$EXTRA_INDEX"
  echo "$REQ_HASH" > .venv/.req-hash
fi
if [ "$SEED" = 1 ]; then
  say "Loading the sample beaches"; python scripts/seed_sample.py
fi

# 4. Start the backend
port_open "$BACKEND_PORT" && fail "Port $BACKEND_PORT is busy. Stop what's using it or run: BACKEND_PORT=8002 $0"
mkdir -p "$ROOT/logs"
say "Starting the backend on http://localhost:$BACKEND_PORT (log: logs/backend.log)"
uvicorn server:app --host 0.0.0.0 --port "$BACKEND_PORT" --reload > "$ROOT/logs/backend.log" 2>&1 &
BACKEND_PID=$!
ok=0
for _ in $(seq 1 90); do
  kill -0 "$BACKEND_PID" 2>/dev/null || { tail -n 30 "$ROOT/logs/backend.log" >&2; fail "The backend stopped while starting (see above)."; }
  if curl -fsS "http://localhost:$BACKEND_PORT/api/health" >/dev/null 2>&1; then ok=1; break; fi
  sleep 1
done
[ "$ok" = 1 ] || { tail -n 30 "$ROOT/logs/backend.log" >&2; fail "The backend didn't answer /api/health within 90 seconds."; }
say "Backend is healthy: $(curl -s "http://localhost:$BACKEND_PORT/api/health")"

# 5. Frontend settings, packages and start
cd "$ROOT/frontend"
echo "REACT_APP_BACKEND_URL=http://localhost:$BACKEND_PORT" > .env.local
LOCK_HASH="$({ cat package.json; cat yarn.lock 2>/dev/null || true; } | cksum | cut -d' ' -f1)"
if [ "$INSTALL" = 1 ] && { [ ! -d node_modules ] || [ "$(cat node_modules/.lock-hash 2>/dev/null || true)" != "$LOCK_HASH" ]; }; then
  say "Installing frontend packages (first run takes a few minutes)"
  if [ -f yarn.lock ]; then yarn install --frozen-lockfile; else yarn install; fi
  echo "$LOCK_HASH" > node_modules/.lock-hash
fi
say "Starting the website on http://localhost:$FRONTEND_PORT — press Ctrl+C to stop everything"
PORT="$FRONTEND_PORT" yarn start
