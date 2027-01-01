# Tide — beaches, tides and lakes worldwide

Live site: https://tide.cool

Tide has two parts:

| Part | Folder | Built with |
|------|--------|-----------|
| Backend API | `backend/` | Python 3.11, FastAPI, served by Uvicorn, data in MongoDB |
| Frontend website | `frontend/` | **React 19 single-page app written in TypeScript, created with Create React App (`react-scripts` 5) and run through CRACO** (Create React App Configuration Override) so Tailwind CSS and path settings can be customised. It is **not** Next.js, Vite or Remix. Routing uses React Router 7, styling uses Tailwind CSS 3 and shadcn/ui components. Packages are managed with **Yarn 1**. |

The frontend talks to the backend at the address in `REACT_APP_BACKEND_URL`; every backend route starts with `/api`.

---

## 1. What you need installed

| Tool | Version | Check with |
|------|---------|-----------|
| Git | any | `git --version` |
| Python | 3.11 | `python3 --version` |
| Node.js | 18 or newer (20 LTS recommended) | `node --version` |
| Yarn | 1.x (classic) | `yarn --version` |
| MongoDB | 6 or newer, running locally or a MongoDB Atlas connection string | `mongosh --version` |

Install Yarn if you don't have it:

```bash
npm install --global yarn
```

Start MongoDB locally (pick the one that fits your computer):

```bash
# macOS with Homebrew
brew tap mongodb/brew
brew install mongodb-community
brew services start mongodb-community

# Ubuntu / Debian (after installing the mongodb-org package)
sudo systemctl start mongod

# Any system with Docker
docker run -d --name tide-mongo -p 27017:27017 mongo:7
```

Check it is running:

```bash
mongosh --eval "db.runCommand({ ping: 1 })"
```

---

## 2. Get the code

```bash
git clone <your-repository-url> tide
cd tide
```

### Quickest way: one script does everything

Once the tools in section 1 are installed, run **one** of these from the project folder:

```bash
./scripts/run-local.sh            # bash (Linux, macOS, Windows WSL)
./scripts/run-local.zsh           # zsh (default shell on macOS)
```

The script:

1. checks Python 3.11+, Node, Yarn and curl are installed
2. starts MongoDB if it isn't running (Docker container `tide-mongo`, Homebrew or systemctl)
3. creates `backend/.env` with local settings if you don't have one
4. creates `backend/.venv` and installs the backend packages (only when `requirements.txt` changes)
5. starts the backend on port 8001 (log in `logs/backend.log`) and waits until `/api/health` says it's healthy
6. writes `frontend/.env.local`, installs the frontend packages (only when they change) and starts the website on http://localhost:3000

Press **Ctrl+C** to stop both the website and the backend.

Options:

```bash
./scripts/run-local.sh --seed         # also load the 15 sample beaches (section 6)
./scripts/run-local.sh --no-install   # skip package installs for a faster start
BACKEND_PORT=8002 FRONTEND_PORT=3001 ./scripts/run-local.sh   # use other ports
BROWSER=none ./scripts/run-local.sh   # don't open a browser tab
```

If you get "permission denied", run `chmod +x scripts/run-local.sh scripts/run-local.zsh` once.

The sections below explain each step by hand, in case you'd rather run them yourself.

---

## 3. Run the backend (FastAPI)

Open a terminal in the project folder.

```bash
cd backend

# create and switch on a virtual environment
python3 -m venv .venv
source .venv/bin/activate          # Windows PowerShell: .venv\Scripts\Activate.ps1

# install the Python packages
pip install --upgrade pip
pip install -r requirements.txt --extra-index-url https://d33sy5i8bnduwe.cloudfront.net/simple/
```

The extra index is needed for the `emergentintegrations` package (AI, email and storage helpers).

### Backend settings: `backend/.env`

Create `backend/.env` (or edit the existing one). One `KEY=value` per line, no quotes, no comments:

```bash
cat > .env <<'EOF'
MONGO_URL=mongodb://localhost:27017
DB_NAME=tide
CORS_ORIGINS=http://localhost:3000
EOF
```

Required:

| Key | What it is |
|-----|-----------|
| `MONGO_URL` | MongoDB connection string |
| `DB_NAME` | database name, for example `tide` |
| `CORS_ORIGINS` | the frontend address allowed to call the API, `http://localhost:3000` when running locally |

Optional — features that use them are simply unavailable or quiet without them:

| Key | Used for |
|-----|---------|
| `EMERGENT_LLM_KEY` | AI beach summaries, photo checks and scenic-photo picks |
| `EMERGENT_EMAIL_KEY` | sending alert, digest and owner-link emails |
| `EMERGENT_STORAGE_KEY` | visitor photo uploads |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_MODE` | donations |
| `YOUTUBE_API_KEY` | weekly big-wave video feed |
| `WINDY_API_KEY` | beach webcams |
| `GSC_CONNECTION_ID`, `GSC_SITE_URL`, `INTEGRATION_PROXY_URL` | Google Search Console insights |
| `INDEXNOW_KEY` | telling Bing about new pages |
| `WEBHOOK_CRON_SECRET` | protects the scheduled-job endpoints |
| `META_APP_ID`, `META_APP_SECRET`, `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET` | Facebook / Instagram features |

### Start the backend

Still inside `backend/` with the virtual environment switched on:

```bash
uvicorn server:app --host 0.0.0.0 --port 8001 --reload
```

Leave this terminal open. Check it is working from a second terminal:

```bash
curl http://localhost:8001/api/health
```

You should get `{"ok":true,"db":"ok"}`. If you get `{"ok":false,"db":"unreachable"}` with status 503, MongoDB isn't running or `MONGO_URL` is wrong. Interactive API docs are at http://localhost:8001/docs.

If you call `POST`, `PUT`, `PATCH` or `DELETE` routes yourself (for example with curl), add the header `-H "X-Tide-Client: web"` — the backend rejects write requests without it. The website sends it automatically.

Stop the backend with `Ctrl + C`.

---

## 4. Run the frontend (React + TypeScript, Create React App via CRACO)

Once the backend is running, open a **second terminal** in the project folder.

```bash
cd frontend

# install the JavaScript packages (use Yarn, not npm, so yarn.lock is respected)
yarn install
```

### Frontend settings: `frontend/.env`

Point the frontend at your local backend (no `/api` at the end, no trailing slash):

```bash
cat > .env.local <<'EOF'
REACT_APP_BACKEND_URL=http://localhost:8001
EOF
```

`.env.local` overrides `frontend/.env` on your computer only, so the deployed settings stay untouched. Only variables starting with `REACT_APP_` reach the browser. Restart `yarn start` after changing them.

### Start the frontend

```bash
yarn start
```

This runs `craco start`, the Create React App development server with hot reload. It opens http://localhost:3000 in your browser; if it doesn't, open that address yourself.

Stop it with `Ctrl + C`.

### Other frontend commands

```bash
yarn build                 # production build into frontend/build (runs craco build)
npx tsc --noEmit -p .      # type-check all TypeScript without building
yarn test                  # run tests (craco test)
```

To preview a production build locally:

```bash
yarn build
npx serve -s build -l 3000
```

---

## 5. Everyday start-up, in short

Terminal 1 — backend:

```bash
cd tide/backend
source .venv/bin/activate
uvicorn server:app --host 0.0.0.0 --port 8001 --reload
```

Terminal 2 — frontend (after the backend is up):

```bash
cd tide/frontend
yarn start
```

Then open http://localhost:3000.

---

## 6. Load sample beaches (recommended for a fresh copy)

The repository includes 15 real beaches with their photos, stories, food, walks, access details and events in `backend/sample_data/sample_beaches.json` — among them Studland, Brighton, Bondi, Fistral, Wreck Beach, Black's Beach, Maspalomas, Cap d'Agde and Strandbad Wannsee (a lake beach).

With MongoDB running and `backend/.env` filled in:

```bash
cd backend
source .venv/bin/activate
python scripts/seed_sample.py
```

You'll see a count per collection, for example `beaches: 15 loaded`. It is safe to run again: records are matched and replaced, beaches you already have are skipped, and nothing is deleted.

Then, with the backend and frontend running, open:

- http://localhost:3000/beach/knoll-beach-studland
- http://localhost:3000/beach/bondi-beach-sydney
- http://localhost:3000/beach/fistral-beach-newquay
- http://localhost:3000/beach/strandbad-wannsee-steglitz-zehlendorf

To refresh the sample from a database that has real data (change the list of beaches in `SLUGS` inside the script if you like):

```bash
python scripts/export_sample.py
```

---

## 7. Good to know

- **Empty database at first.** A fresh local MongoDB has no beaches. Load the sample beaches (see section 6) so pages look complete straight away; everything else fills in as the backend fetches data from its public sources (OpenStreetMap, Open-Meteo, Wikipedia, Wikimedia Commons), subject to their rate limits. For a full copy of real data, use `mongodump` / `mongorestore`.
- **Nude mode and owner controls.** Nude mode is switched on from the site itself and stored per browser tab. The owner page is at http://localhost:3000/owner and needs email sending (`EMERGENT_EMAIL_KEY`) to send the private link.
- **Ports.** Backend `8001`, frontend `3000`. If `3000` is busy, `yarn start` offers another port — add that address to `CORS_ORIGINS` in `backend/.env` and restart the backend.
- **Common problems.**
  - `ModuleNotFoundError` when starting the backend: the virtual environment isn't switched on — run `source .venv/bin/activate`.
  - `ServerSelectionTimeoutError`: MongoDB isn't running or `MONGO_URL` is wrong.
  - Browser shows CORS errors: `CORS_ORIGINS` doesn't match the frontend address.
  - Frontend loads but nothing appears: `REACT_APP_BACKEND_URL` is wrong or the backend isn't running.
