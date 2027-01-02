#!/usr/bin/env bash
# Installs everything Tide needs (system tools + project packages). Safe to run again.
# Usage: ./install.sh [--project-only]
set -euo pipefail

SELF="$0"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
EXTRA_INDEX="https://d33sy5i8bnduwe.cloudfront.net/simple/"
SYSTEM=1

for arg in "$@"; do
  case "$arg" in
    --project-only) SYSTEM=0 ;;
    -h|--help) echo "Usage: $SELF [--project-only]   (--project-only skips system tools)"; exit 0 ;;
    *) echo "Unknown option: $arg" >&2; exit 1 ;;
  esac
done

say()  { printf '\033[1;36m▸ %s\033[0m\n' "$*"; }
ok()   { printf '\033[1;32m✓ %s\033[0m\n' "$*"; }
fail() { printf '\033[1;31m✗ %s\033[0m\n' "$*" >&2; exit 1; }
has()  { command -v "$1" >/dev/null 2>&1; }
py_ok() { has "$1" && "$1" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 11) else 1)' 2>/dev/null; }
node_ok() { has node && [ "$(node -p 'process.versions.node.split(".")[0]')" -ge 18 ]; }

install_macos() {
  if ! xcode-select -p >/dev/null 2>&1; then
    say "Installing Apple's command-line tools — click Install in the pop-up, then run ./install.sh again"
    xcode-select --install || true
    exit 1
  fi
  if ! has brew; then
    say "Installing Homebrew"
    NONINTERACTIVE=1 /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
  fi
  for b in /opt/homebrew/bin/brew /usr/local/bin/brew; do [ -x "$b" ] && eval "$("$b" shellenv)" && break; done
  has brew || fail "Homebrew didn't install. See STARTERS_GUIDE.md (macOS step 3)."
  if ! grep -q 'brew shellenv' "$HOME/.zprofile" 2>/dev/null; then
    echo "eval \"\$($(command -v brew) shellenv)\"" >> "$HOME/.zprofile"
  fi
  say "Installing Git, Python 3.11 and Node 20 with Homebrew"
  brew install git python@3.11 node@20
  brew link --overwrite --force node@20 >/dev/null 2>&1 || true
  has yarn || npm install --global yarn
  if ! has docker; then
    say "Installing Docker Desktop"
    brew install --cask docker
  fi
  open -a Docker >/dev/null 2>&1 || true
}

install_linux() {
  has apt-get || fail "Automatic install supports macOS and Ubuntu/Debian (including Windows WSL). Install the tools by hand — see STARTERS_GUIDE.md."
  say "Installing basic tools (you may be asked for your password)"
  sudo apt-get update
  sudo apt-get install -y git curl ca-certificates build-essential software-properties-common
  if ! py_ok python3.11 && ! py_ok python3; then
    say "Installing Python 3.11"
    if grep -qi ubuntu /etc/os-release; then sudo add-apt-repository -y ppa:deadsnakes/ppa && sudo apt-get update; fi
    sudo apt-get install -y python3.11 python3.11-venv python3.11-dev
  fi
  PYV="$(for c in python3.11 python3.12 python3; do py_ok "$c" && echo "$c" && break; done)"
  [ -n "$PYV" ] && sudo apt-get install -y "$PYV-venv" >/dev/null 2>&1 || true
  if ! node_ok; then
    say "Installing Node 20"
    curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
    sudo apt-get install -y nodejs
  fi
  has yarn || sudo npm install --global yarn
  if ! has docker; then
    if grep -qi microsoft /proc/version 2>/dev/null; then
      say "Windows WSL: install Docker Desktop on Windows and switch on WSL integration for Ubuntu (STARTERS_GUIDE.md, Windows step 2)"
    else
      say "Installing Docker"
      curl -fsSL https://get.docker.com | sudo sh
      sudo usermod -aG docker "$USER"
      say "Log out and back in once so Docker works without sudo"
    fi
  fi
}

# 1. System tools
if [ "$SYSTEM" = 1 ]; then
  case "$(uname -s)" in
    Darwin) install_macos ;;
    Linux) install_linux ;;
    *) fail "Unsupported system $(uname -s). On Windows, run this inside WSL (see STARTERS_GUIDE.md)." ;;
  esac
fi

PY=""
for c in python3.11 python3.12 python3; do py_ok "$c" && { PY="$c"; break; }; done
[ -n "$PY" ] || fail "Python 3.11 or newer is missing."
node_ok || fail "Node 18 or newer is missing."
has yarn || fail "Yarn is missing. Run: npm install --global yarn"

# 2. Backend
cd "$ROOT/backend"
if [ ! -f .env ]; then
  say "Creating backend/.env with local defaults"
  printf 'MONGO_URL=mongodb://localhost:27017\nDB_NAME=tide\nCORS_ORIGINS=http://localhost:3000\n' > .env
fi
[ -d .venv ] || { say "Creating the Python virtual environment"; "$PY" -m venv .venv; }
say "Installing backend packages (a few minutes the first time)"
.venv/bin/python -m pip install --upgrade pip >/dev/null
grep -v -E '^(litellm|emergentintegrations)' requirements.txt > .venv/requirements-local.txt
.venv/bin/pip install -r .venv/requirements-local.txt --extra-index-url "$EXTRA_INDEX"
.venv/bin/pip install "$(grep -E '^emergentintegrations' requirements.txt)" --extra-index-url "$EXTRA_INDEX"
cksum requirements.txt | cut -d' ' -f1 > .venv/.req-hash

# 3. Frontend
cd "$ROOT/frontend"
[ -f .env.local ] || echo "REACT_APP_BACKEND_URL=http://localhost:8001" > .env.local
say "Installing website packages (a few minutes the first time)"
if [ -f yarn.lock ]; then yarn install --frozen-lockfile; else yarn install; fi
{ cat package.json; cat yarn.lock 2>/dev/null || true; } | cksum | cut -d' ' -f1 > node_modules/.lock-hash

# 4. Database image
if has docker && docker info >/dev/null 2>&1; then
  say "Downloading the MongoDB 7 image"
  docker pull mongo:7 >/dev/null
else
  say "Docker isn't running yet — open Docker Desktop before starting Tide"
fi

ok "Everything is installed. Start Tide with: ./tide.sh start   (stop with: ./tide.sh stop)"
