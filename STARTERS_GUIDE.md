# Tide — Starters Guide

This guide is for you if you've **never set up a coding project before** and your computer has nothing installed. By the end, Tide will be running on your own computer at http://localhost:3000.

It takes about **45–60 minutes** the first time, mostly waiting for downloads. You only do this once.

---

## What you're about to install, in plain words

| Tool | What it is | Why Tide needs it |
|---|---|---|
| **Terminal** | A window where you type commands. Already on your computer. | Every step below is a command you paste into it. |
| **Git** | Downloads and tracks code. | To get Tide's code. |
| **Python 3.11** | A programming language. | Tide's backend (the part that fetches weather, tides and photos) is written in Python. |
| **Node.js 20** | Runs JavaScript outside a browser. | Builds and runs Tide's website. |
| **Yarn** | Installs website packages. | Tide's website uses Yarn to install what it needs. |
| **Docker Desktop** | Runs ready-made programs in a box. | The easiest way to run **MongoDB**, the database that stores beaches. |

Tide's website is a **React app written in TypeScript**, made with Create React App. Tide's backend is a **Python FastAPI** app. You don't need to know either to run it.

---

## How to use this guide

- Pick your computer below: **macOS**, **Windows** or **Linux**. Follow only that part, then jump to **"Get Tide and run it"**.
- Copy each grey box, paste it into the terminal and press **Enter**. Wait until it finishes (you'll see the prompt again, often ending in `$` or `%`) before the next one.
- Lines starting with `#` are notes — you can paste them too, they do nothing.
- If the terminal asks for your password, type your computer login password. **Nothing appears while you type** — that's normal. Press Enter.
- After installing something, if a command says "not found", **close the terminal and open a new one**, then try again.

---

## macOS

### 1. Open the Terminal

Press **⌘ Cmd + Space**, type **Terminal**, press **Enter**.

### 2. Install Apple's command-line tools (includes Git)

```bash
xcode-select --install
```

A window pops up — click **Install** and wait (5–15 minutes). If it says they're already installed, carry on.

### 3. Install Homebrew (an app store for the terminal)

```bash
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
```

When it finishes, it prints **"Next steps"** with two or three lines to run. **Copy and run those lines** — they make the `brew` command work. On Apple-silicon Macs (M1/M2/M3/M4) they look like:

```bash
echo 'eval "$(/opt/homebrew/bin/brew shellenv)"' >> ~/.zprofile
eval "$(/opt/homebrew/bin/brew shellenv)"
```

Check it works:

```bash
brew --version
```

### 4. Install Python, Node, Yarn and Git

```bash
brew install python@3.11 node@20 git
brew link --overwrite node@20
npm install --global yarn
```

### 5. Install Docker Desktop

```bash
brew install --cask docker
open -a Docker
```

Docker opens — accept the terms, skip signing in if you like, and wait until the whale icon in the top menu bar stops animating.

### 6. Check everything

```bash
git --version
python3.11 --version
node --version
yarn --version
docker --version
```

Each should print a version number. Now go to **"Get Tide and run it"**.

---

## Windows (10 or 11)

Tide runs best on Windows through **WSL**, which gives you a Linux terminal inside Windows.

### 1. Install WSL (Ubuntu)

1. Click **Start**, type **PowerShell**, right-click **Windows PowerShell** → **Run as administrator**.
2. Paste:

```powershell
wsl --install -d Ubuntu
```

3. **Restart your computer** when asked.
4. After restarting, an **Ubuntu** window opens by itself (or open **Ubuntu** from the Start menu). Choose a username and password — remember them.

From now on, type every command into the **Ubuntu** window, not PowerShell.

### 2. Install Docker Desktop

1. Download it from https://www.docker.com/products/docker-desktop/ and run the installer. Keep **"Use WSL 2"** ticked.
2. Open Docker Desktop → **Settings** (gear icon) → **Resources → WSL integration** → switch on **Ubuntu** → **Apply & restart**.

### 3. Install Python, Node, Yarn and Git (in the Ubuntu window)

Follow the **Linux (Ubuntu)** steps 1–3 below exactly, inside the Ubuntu window — skip the Linux Docker step, because Docker Desktop already covers it.

---

## Linux (Ubuntu 22.04 / 24.04, also Windows WSL)

### 1. Basic tools and Git

```bash
sudo apt update
sudo apt install -y git curl build-essential software-properties-common
```

### 2. Python 3.11

```bash
sudo add-apt-repository -y ppa:deadsnakes/ppa
sudo apt update
sudo apt install -y python3.11 python3.11-venv python3.11-dev
```

### 3. Node 20 and Yarn

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
sudo npm install --global yarn
```

### 4. Docker (Linux only — Windows users skip this)

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
```

**Log out and back in** (or restart) so you can use Docker without `sudo`.

### 5. Check everything

```bash
git --version
python3.11 --version
node --version
yarn --version
docker --version
```

---

## Get Tide and run it (all computers)

### 1. Make sure Docker is running

- **macOS / Windows:** open **Docker Desktop** and wait until it says it's running.
- **Linux:** it starts by itself.

### 2. Download Tide's code

```bash
cd ~
git clone <your-github-repository-url> tide
cd tide
```

Replace `<your-github-repository-url>` with the address of your Tide repository on GitHub (the green **Code** button → copy the HTTPS address).

### 3. The two-command way (recommended)

```bash
chmod +x install.sh install.zsh tide.sh tide.zsh
./install.sh            # macOS: ./install.zsh — installs all the tools and packages
./tide.sh start --seed  # macOS: ./tide.zsh start --seed
```

`install` can also install Git, Python, Node, Yarn and Docker for you, so you can skip the install sections above (on macOS, click **Install** if Apple asks for its command-line tools, then run `./install.zsh` again). When `start` says **"Tide is running"**, open http://localhost:3000. Stop with `./tide.sh stop` (or `./tide.zsh stop`), check with `status`.

### 3b. Or: start Tide in the terminal window

On **macOS** (zsh):

```bash
chmod +x scripts/run-local.sh scripts/run-local.zsh
./scripts/run-local.zsh --seed
```

On **Windows (Ubuntu window)** or **Linux** (bash):

```bash
chmod +x scripts/run-local.sh scripts/run-local.zsh
./scripts/run-local.sh --seed
```

What happens (the first time takes 5–15 minutes):

1. It checks your tools.
2. It starts the MongoDB database in Docker.
3. It creates the backend settings and installs the backend's Python packages.
4. It loads 15 sample beaches (`--seed`) so the site isn't empty.
5. It starts the backend and waits until it says **"Backend is healthy"**.
6. It installs the website's packages and starts the website.

When you see **"Compiled"** (it may say "Compiled with warnings" — that's fine), open your browser at:

**http://localhost:3000**

Try a sample beach: http://localhost:3000/beach/knoll-beach-studland

### 4. Stop Tide

Click in the terminal window and press **Ctrl + C**. This stops both the website and the backend. The database keeps running in Docker, with your data saved.

### 5. Start Tide again next time

```bash
cd ~/tide
./scripts/run-local.sh          # or ./scripts/run-local.zsh on macOS
```

Much faster now — nothing needs installing again unless the code's packages change.

---

## If something goes wrong

| You see | What to do |
|---|---|
| `command not found: brew` / `node` / `yarn` | Close the terminal, open a new one, try again. On macOS, re-run the two "Next steps" lines from the Homebrew install. |
| `Python 3.11 or newer is needed` | Re-run the Python install step for your computer. |
| `MongoDB isn't running` | Open Docker Desktop and wait until it's running, then run the script again. |
| `permission denied` when running the script | Run `chmod +x scripts/run-local.sh scripts/run-local.zsh` once. |
| `Cannot connect to the Docker daemon` (Linux) | Log out and back in after the Docker install, or run `sudo systemctl start docker`. |
| `Port 8001 is busy` or port 3000 is busy | Something else is using it. Close other terminals running Tide, or start on other ports: `BACKEND_PORT=8002 FRONTEND_PORT=3001 ./scripts/run-local.sh` |
| `The backend stopped while starting` | The last lines of `logs/backend.log` are shown — they say what's wrong. Often a package didn't install: run the script again. |
| The page opens but shows no beaches | Run the script once with `--seed`, or give pages a minute — Tide fetches data from public sources on first visit. |
| Very slow first page loads | Normal. Weather, tides and photos are fetched live the first time, then saved. |

Still stuck? The backend's log is in `logs/backend.log` in the Tide folder — it usually names the problem.

---

## Words you might meet

- **Backend** — the part of Tide that runs on a server, fetches weather, tides and photos, and stores them in the database. Runs at http://localhost:8001.
- **Frontend / website** — what you see in the browser. Runs at http://localhost:3000.
- **API** — the addresses the website uses to ask the backend for data, all starting with `/api`. See them at http://localhost:8001/docs.
- **Database (MongoDB)** — where beaches, photos and visitor ratings are stored.
- **Virtual environment (`.venv`)** — a private folder of Python packages just for Tide, so nothing else on your computer is affected.
- **`localhost`** — "this computer". Nobody else can see your local Tide.

When you're comfortable, the [README](README.md) explains each step in more detail, all the scripts, and the full list of API endpoints.
