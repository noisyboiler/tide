# Tide — beaches, tides and lakes worldwide

**Code**

[![Python](https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white)](https://www.python.org/) [![FastAPI](https://img.shields.io/badge/FastAPI-0.141-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/) [![Uvicorn](https://img.shields.io/badge/Uvicorn-0.25-2C2C2C?logo=gunicorn&logoColor=white)](https://www.uvicorn.org/) [![Pydantic](https://img.shields.io/badge/Pydantic-2.14-E92063?logo=pydantic&logoColor=white)](https://docs.pydantic.dev/) [![Motor](https://img.shields.io/badge/Motor-3.7-47A248?logo=mongodb&logoColor=white)](https://motor.readthedocs.io/) [![TypeScript](https://img.shields.io/badge/TypeScript-4.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/) [![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/) [![Create React App](https://img.shields.io/badge/Create_React_App-5_via_CRACO-09D3AC?logo=createreactapp&logoColor=white)](https://create-react-app.dev/) [![React Router](https://img.shields.io/badge/React_Router-7-CA4245?logo=reactrouter&logoColor=white)](https://reactrouter.com/) [![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/) [![Leaflet](https://img.shields.io/badge/Leaflet-1.9-199900?logo=leaflet&logoColor=white)](https://leafletjs.com/)

**Infrastructure**

[![Website](https://img.shields.io/website?url=https%3A%2F%2Ftide.cool&label=tide.cool&up_message=online&down_message=offline)](https://tide.cool) [![API health](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Ftide.cool%2Fapi%2Fhealth&query=%24.db&label=API%20database&color=brightgreen)](https://tide.cool/api/health) [![MongoDB](https://img.shields.io/badge/MongoDB-7-47A248?logo=mongodb&logoColor=white)](https://www.mongodb.com/) [![Node.js](https://img.shields.io/badge/Node.js-20-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/) [![Yarn](https://img.shields.io/badge/Yarn-1-2C8EBB?logo=yarn&logoColor=white)](https://classic.yarnpkg.com/) [![Docker](https://img.shields.io/badge/Docker-MongoDB_container-2496ED?logo=docker&logoColor=white)](https://www.docker.com/) [![Stripe](https://img.shields.io/badge/Stripe-donations-635BFF?logo=stripe&logoColor=white)](https://stripe.com/) [![Hosted on](https://img.shields.io/badge/Hosted_on-Emergent-111827?logo=rocket&logoColor=white)](https://emergent.sh/) [![Data](https://img.shields.io/badge/Data-OpenStreetMap-7EBC6F?logo=openstreetmap&logoColor=white)](https://www.openstreetmap.org/copyright) [![Weather](https://img.shields.io/badge/Weather-Open--Meteo-FF8C00?logo=icloud&logoColor=white)](https://open-meteo.com/) [![Photos](https://img.shields.io/badge/Photos-Wikimedia_Commons-006699?logo=wikimediacommons&logoColor=white)](https://commons.wikimedia.org/)


Live site: https://tide.cool

**New to all this and have nothing installed?** Start with the [Starters Guide](STARTERS_GUIDE.md) — it walks you through every install step on macOS, Windows and Linux.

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
| `EMERGENT_EMAIL_KEY` | sending alert, digest and confirmation emails |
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
- **Nude mode.** Nude mode is switched on from the site itself and stored per browser tab.
- **Ports.** Backend `8001`, frontend `3000`. If `3000` is busy, `yarn start` offers another port — add that address to `CORS_ORIGINS` in `backend/.env` and restart the backend.
- **Common problems.**
  - `ModuleNotFoundError` when starting the backend: the virtual environment isn't switched on — run `source .venv/bin/activate`.
  - `ServerSelectionTimeoutError`: MongoDB isn't running or `MONGO_URL` is wrong.
  - Browser shows CORS errors: `CORS_ORIGINS` doesn't match the frontend address.
  - Frontend loads but nothing appears: `REACT_APP_BACKEND_URL` is wrong or the backend isn't running.

---

## 8. Scripts

| Script | Run from | What it does |
|---|---|---|
| `scripts/run-local.sh` | project folder | Starts everything locally in bash: checks tools, starts MongoDB, installs packages when they change, starts the backend, waits until healthy, starts the website. Ctrl+C stops it all. |
| `scripts/run-local.zsh` | project folder | The same, written for zsh (the default shell on macOS). |
| `backend/scripts/seed_sample.py` | `backend/` (venv on) | Loads 15 sample beaches with their photos, stories, food, walks and more. Safe to run again; never deletes anything. |
| `backend/scripts/export_sample.py` | `backend/` (venv on) | Rebuilds `backend/sample_data/sample_beaches.json` from a database that has real data. Edit its `SLUGS` list to choose the beaches. |
| `backend/scripts/fetch_beach_photos.py` | `backend/` (venv on) | Finds freely licensed Wikimedia Commons photos near each beach and adds them to `backend/coastal_images.json`. Add `--dry` to preview without saving. |

Run-script options (same for both):

```bash
./scripts/run-local.sh --seed         # also load the sample beaches
./scripts/run-local.sh --no-install   # skip package installs for a faster start
BACKEND_PORT=8002 FRONTEND_PORT=3001 ./scripts/run-local.sh
BROWSER=none ./scripts/run-local.sh   # don't open a browser tab
```

The backend log is written to `logs/backend.log` (not committed to git).

Python scripts need the backend's virtual environment switched on first:

```bash
cd backend
source .venv/bin/activate
python scripts/seed_sample.py
python scripts/export_sample.py
python scripts/fetch_beach_photos.py --dry
```

---

## 9. The API

Every backend address starts with `/api`. Locally that's `http://localhost:8001/api/...`; live it's `https://tide.cool/api/...`.

- **Interactive docs:** with the backend running, open http://localhost:8001/docs to see and try every endpoint in the browser (http://localhost:8001/redoc for a read-only version).
- **Reading data:** `GET` requests need nothing extra:

```bash
curl http://localhost:8001/api/health
curl "http://localhost:8001/api/sunny-week?lat=50.66&lon=-1.95"
curl http://localhost:8001/api/beach-pages/knoll-beach-studland
```

- **Sending data:** `POST`, `PUT`, `PATCH` and `DELETE` requests must include the header `X-Tide-Client: web` (the website adds it automatically), otherwise they're refused with "Missing app header":

```bash
curl -X POST http://localhost:8001/api/<endpoint> \
  -H "Content-Type: application/json" -H "X-Tide-Client: web" \
  -d '{"example": "value"}'
```

- **Health check:** `GET /api/health` returns `{"ok": true, "db": "ok"}` (status 200) when the backend is up and MongoDB answers, or `{"ok": false, "db": "unreachable"}` (status 503) when it can't reach the database. Use it for load balancers and uptime monitors.
- **Weekly digest job:** `POST /api/cron/weekly-digest` with `Authorization: Bearer <WEBHOOK_CRON_SECRET>` sends the weekly beach digest. It's scheduled every Sunday at 09:00 UTC.
- **Payments:** Stripe calls `POST /api/stripe/webhook` after a donation; it checks Stripe's signature, so don't call it by hand.
- **Sitemaps:** search engines read `/sitemap.xml` on the website, which points at `/api/sitemaps/...`.
- **Rate limits:** many endpoints fetch live data from public services (Open-Meteo, OpenStreetMap Overpass, Wikimedia, Wikipedia and others) and cache the results in MongoDB. The first request for a beach can be slow; repeat requests are fast.

### All endpoints

<details>
<summary>Show the full list of endpoints</summary>

| Method | Path | What it does | Query options |
|---|---|---|---|
| GET | `/api/access-map` | Access Map | kind, s, n, w, e |
| POST | `/api/auth/logout` | Logout |  |
| GET | `/api/auth/me` | Auth Me |  |
| POST | `/api/auth/session` | Create Session |  |
| GET | `/api/backgrounds` | Backgrounds |  |
| GET | `/api/beach-cams` | Beach Cams | offset, country, live, lat, lon, category … |
| GET | `/api/beach-count` | Beach Count |  |
| GET | `/api/beach-highlights` | Beach Highlights |  |
| GET | `/api/beach-of-the-day` | Beach Of The Day | day |
| GET | `/api/beach-of-the-day/another` | Another Beach | exclude |
| GET | `/api/beach-pages` | Beach Pages | country, region |
| GET | `/api/beach-pages/{slug}` | Beach Page |  |
| GET | `/api/beach-pages/{slug}/access` | Beach Access |  |
| GET | `/api/beach-pages/{slug}/aurora` | Beach Aurora |  |
| GET | `/api/beach-pages/{slug}/calmer` | Calmer Nearby |  |
| GET | `/api/beach-pages/{slug}/events` | Beach Events |  |
| POST | `/api/beach-pages/{slug}/events/search` | Start Event Search |  |
| GET | `/api/beach-pages/{slug}/fact` | Beach Fact |  |
| GET | `/api/beach-pages/{slug}/food` | Beach Food |  |
| GET | `/api/beach-pages/{slug}/history` | Beach History |  |
| GET | `/api/beach-pages/{slug}/leave` | Beach Leave | from_lat, from_lon |
| GET | `/api/beach-pages/{slug}/lifeguards` | Beach Lifeguards |  |
| GET | `/api/beach-pages/{slug}/low-tide` | Low Tide Walks |  |
| GET | `/api/beach-pages/{slug}/markets` | Beach Markets |  |
| GET | `/api/beach-pages/{slug}/moon` | Beach Moon |  |
| GET | `/api/beach-pages/{slug}/nature` | Beach Nature |  |
| GET | `/api/beach-pages/{slug}/nearby` | Nearby Beaches |  |
| GET | `/api/beach-pages/{slug}/news` | Beach News |  |
| GET | `/api/beach-pages/{slug}/planner` | Beach Planner |  |
| GET | `/api/beach-pages/{slug}/planner-nearby` | Planner Nearby |  |
| GET | `/api/beach-pages/{slug}/pollution-news` | Beach Pollution News |  |
| POST | `/api/beach-pages/{slug}/sewage-reports` | Add Sewage Report |  |
| GET | `/api/beach-pages/{slug}/sewage-reports` | Beach Sewage Reports |  |
| GET | `/api/beach-pages/{slug}/social` | Beach Social |  |
| GET | `/api/beach-pages/{slug}/stories` | Beach Stories |  |
| GET | `/api/beach-pages/{slug}/story-line` | Beach Story Line |  |
| GET | `/api/beach-pages/{slug}/summary` | Beach Ai Summary |  |
| GET | `/api/beach-pages/{slug}/sun` | Beach Sun |  |
| GET | `/api/beach-pages/{slug}/surf-school-listings` | Surf School Listings |  |
| POST | `/api/beach-pages/{slug}/surf-school-listings` | Add Surf School Listing |  |
| GET | `/api/beach-pages/{slug}/surf-schools` | Beach Surf Schools |  |
| GET | `/api/beach-pages/{slug}/surf-videos` | Beach Surf Videos |  |
| GET | `/api/beach-pages/{slug}/swell-week` | Beach Swell Week |  |
| GET | `/api/beach-pages/{slug}/swim` | Beach Swim |  |
| GET | `/api/beach-pages/{slug}/towns` | Beach Towns |  |
| POST | `/api/beach-pages/{slug}/view` | Count Beach View |  |
| GET | `/api/beach-pages/{slug}/visit` | Beach Visit |  |
| POST | `/api/beach-pages/{slug}/visitor-photos` | Add Visitor Photo |  |
| GET | `/api/beach-pages/{slug}/walks` | Beach Walks |  |
| GET | `/api/beach-pages/{slug}/warnings` | Beach Warnings |  |
| GET | `/api/beach-pages/{slug}/water-quality` | Beach Water Quality |  |
| GET | `/api/beach-pages/{slug}/watersports` | Beach Watersports |  |
| GET | `/api/beach-pages/{slug}/watersports-listings` | Watersports Listings |  |
| GET | `/api/beach-pages/{slug}/watersports-places` | Beach Watersports Places |  |
| GET | `/api/beach-pages/{slug}/webcams` | Beach Webcams | refresh |
| GET | `/api/beach-pages/{slug}/wiki` | Beach Wiki |  |
| GET | `/api/beach-pages/{slug}/wildlife-season` | Wildlife Season |  |
| GET | `/api/beach-pages/{slug}/wrecks` | Beach Wrecks |  |
| GET | `/api/beach-pins` | Beach Pins | grid, s, n, w, e |
| POST | `/api/beach-readings` | Beach Readings |  |
| GET | `/api/beach-temps` | Beach Temps |  |
| GET | `/api/beach-waves` | Waves Near | lat, lon |
| GET | `/api/beaches` | Search Beaches | q, lat, lon |
| GET | `/api/beaches-near` | Beaches Near | lat, lon |
| GET | `/api/beautiful-votes` | Beautiful Votes | device |
| POST | `/api/beautiful-votes` | Vote Beautiful |  |
| GET | `/api/big-swells` | Big Swells | min_wave, limit |
| GET | `/api/bookmarks` | List Bookmarks | before |
| GET | `/api/calmest` | Calmest Beach | slugs |
| GET | `/api/calmest-near` | Calmest Near | lat, lon |
| GET | `/api/cam-of-the-day` | Cam Of The Day |  |
| GET | `/api/coastal-photos` | Coastal Photos | region |
| POST | `/api/coastal-photos` | Add Coastal Photo |  |
| GET | `/api/coastline-league` | Coastline League |  |
| GET | `/api/coldest-beach` | Coldest Beach |  |
| GET | `/api/collections` | Collections Index |  |
| GET | `/api/collections/{key}` | Collection |  |
| GET | `/api/country-map` | Country Map |  |
| GET | `/api/cover-of-the-week` | Cover Of The Week |  |
| POST | `/api/cron/weekly-digest` | Cron Weekly Digest |  |
| POST | `/api/donations/checkout` | Donate |  |
| GET | `/api/donations/options` | Options |  |
| GET | `/api/events-map` | Events Map | s, n, w, e |
| GET | `/api/events-near` | Events Near | lat, lon |
| GET | `/api/fact-of-the-day` | Fact Of The Day |  |
| GET | `/api/feed` | Feed | tab, before |
| GET | `/api/files/{path}` | Download |  |
| GET | `/api/food-map` | Food Map | s, n, w, e |
| GET | `/api/fun-facts` | Fun Facts | n |
| GET | `/api/handles/check` | Check Handle | handle |
| GET | `/api/health` | Health |  |
| GET | `/api/html` | Html Index |  |
| GET | `/api/html/beach/{slug}` | Html Beach |  |
| GET | `/api/html/beaches/{country}` | Html Country |  |
| GET | `/api/html/lakes` | Html Lakes |  |
| GET | `/api/html/lakes/{slug}` | Html Lake |  |
| GET | `/api/html/map` | Html Map |  |
| GET | `/api/html/webcams` | Html Webcams |  |
| GET | `/api/huge-waves` | Huge Waves |  |
| GET | `/api/ice-swims` | Ice Swims |  |
| POST | `/api/image-credits` | Image Credits |  |
| GET | `/api/instagram/callback` | Callback | state, code, error |
| POST | `/api/instagram/connect` | Connect |  |
| DELETE | `/api/instagram/connection` | Disconnect |  |
| GET | `/api/instagram/media` | Media | after |
| POST | `/api/instagram/share` | Share |  |
| GET | `/api/instagram/status` | Status |  |
| GET | `/api/lake-temp` | Lake Temp | lat, lon |
| GET | `/api/lakes` | Lake League |  |
| GET | `/api/lakes/{slug}` | Lake Beaches |  |
| GET | `/api/limits` | Feed Limits |  |
| GET | `/api/loved-lake-beaches` | Loved Lake Beaches |  |
| GET | `/api/map-search` | Map Search | q |
| GET | `/api/map-wrecks` | Map Wrecks | s, n, w, e |
| GET | `/api/map-wrecks-famous` | Map Wrecks Famous |  |
| GET | `/api/map/wildlife` | Map Wildlife | s, w, n, e |
| DELETE | `/api/me` | Delete Account |  |
| PATCH | `/api/me` | Update Me |  |
| GET | `/api/me/collected` | List Collected | kind, before |
| POST | `/api/me/fav-scenes` | Add Fav Scene |  |
| POST | `/api/me/fav-scenes/remove` | Remove Fav Scene |  |
| POST | `/api/me/onboard` | Onboard |  |
| GET | `/api/me/scene-of-the-day` | Scene Of The Day | day |
| POST | `/api/me/tide-spots` | Add Tide Spot |  |
| POST | `/api/me/tide-spots/remove` | Remove Tide Spot |  |
| GET | `/api/most-visited` | Most Visited |  |
| GET | `/api/naturist-beaches` | Naturist Beaches | lat, lon |
| GET | `/api/naturist-bonus` | Naturist Bonus |  |
| GET | `/api/naturist-cams` | Naturist Cams | lat, lon |
| GET | `/api/naturist-league` | Naturist League | sort, lgbtq |
| GET | `/api/naturist-lgbtq` | Naturist Lgbtq | lat, lon |
| GET | `/api/naturist-people` | Naturist People | lat, lon, name, town |
| POST | `/api/naturist-ratings` | Rate Naturist |  |
| GET | `/api/naturist-spot` | Naturist Spot | lat, lon, name, nudism |
| GET | `/api/naturist-top` | Naturist Top |  |
| GET | `/api/naturist-world` | Naturist World |  |
| GET | `/api/nearest-beach` | Nearest Beach | lat, lon |
| GET | `/api/notes` | List Notes |  |
| POST | `/api/notes` | Add Note |  |
| DELETE | `/api/notes/{note_id}` | Delete Note |  |
| POST | `/api/notes/{note_id}/pin` | Pin Note |  |
| GET | `/api/notifications` | List Notifications |  |
| POST | `/api/notifications/read` | Mark Read |  |
| GET | `/api/notifications/unread_count` | Unread Count |  |
| GET | `/api/party-beaches` | Party Beaches |  |
| GET | `/api/payments/status/{session_id}` | Payment Status |  |
| GET | `/api/photo-of-the-day` | Photo Of The Day |  |
| GET | `/api/place-name` | Place Name | lat, lon |
| GET | `/api/places` | Search Places | q |
| GET | `/api/random-beach` | Random Beach | naturist |
| GET | `/api/recent-conditions` | Recent Conditions | slugs |
| GET | `/api/search` | Search | q |
| GET | `/api/secret-beaches` | Secret Beaches | all |
| GET | `/api/sewage-hotspots` | Sewage Hotspots |  |
| GET | `/api/sewage-news` | Sewage News |  |
| GET | `/api/sewage-now` | Sewage Now |  |
| GET | `/api/sewage-reports/map` | Sewage Reports Map |  |
| GET | `/api/sewage-reports/recent` | Recent Sewage Reports |  |
| GET | `/api/sewage-reports/{rid}` | Sewage Report One |  |
| POST | `/api/sewage-reports/{rid}/flag` | Flag Sewage Report |  |
| POST | `/api/sewage-reports/{rid}/photo` | Add Sewage Photo |  |
| GET | `/api/sewage-reports/{rid}/photo` | Sewage Photo |  |
| GET | `/api/share/beach/{slug}` | Share Beach |  |
| GET | `/api/shark-map` | Shark Map |  |
| GET | `/api/shark-news` | Shark News |  |
| GET | `/api/sitemap-beaches.xml` | Beach Sitemap | page |
| GET | `/api/sitemap-html.xml` | Html Sitemap | page |
| GET | `/api/sitemap-index.xml` | Sitemap Index |  |
| GET | `/api/sitemaps/beaches-{country}.xml` | Country Beach Sitemap |  |
| GET | `/api/sitemaps/html-beaches-{country}.xml` | Html Beaches Sitemap |  |
| GET | `/api/sitemaps/html-{country}.xml` | Country Html Sitemap |  |
| GET | `/api/sitemaps/html.xml` | Html Pages Sitemap |  |
| GET | `/api/sitemaps/lake-beaches-{country}.xml` | Lake Beaches Sitemap |  |
| GET | `/api/sitemaps/lakes.xml` | Lakes Sitemap |  |
| GET | `/api/sitemaps/maps.xml` | Maps Sitemap |  |
| GET | `/api/sitemaps/places.xml` | Places Sitemap |  |
| GET | `/api/sitemaps/site.xml` | Site Sitemap |  |
| GET | `/api/sitemaps/webcams.xml` | Webcams Sitemap |  |
| GET | `/api/skinny-dips` | Skinny Dips |  |
| GET | `/api/snorkel-picks` | Snorkel Picks |  |
| GET | `/api/species/search` | Species Search | q |
| GET | `/api/species/{taxon_id}/beaches` | Species Beaches |  |
| GET | `/api/story-archive` | Story Archive |  |
| GET | `/api/story-of-the-day` | Story Of The Day |  |
| POST | `/api/stripe/webhook` | Stripe Webhook |  |
| GET | `/api/sun-cams` | Sun Cams | phase |
| GET | `/api/sunny-week` | Sunny Week | lat, lon |
| GET | `/api/sunset-cams` | Sunset Cams |  |
| GET | `/api/supporters` | Supporters |  |
| POST | `/api/surf-alerts` | Subscribe Surf Alerts |  |
| GET | `/api/surf-alerts/confirm` | Confirm Surf Alerts | token |
| GET | `/api/surf-alerts/stop` | Stop Surf Alerts | token |
| GET | `/api/surf-classics` | Surf Classics |  |
| GET | `/api/surf-images` | Surf Images |  |
| GET | `/api/surf-map` | Surf Map |  |
| GET | `/api/surf-news` | Surf News |  |
| GET | `/api/surf-school-directory` | Surf School Directory |  |
| GET | `/api/surf-school-listings/confirm` | Confirm Surf School | token |
| GET | `/api/surf-school-listings/remove` | Remove Surf School | token |
| GET | `/api/surf-school-pins` | Surf School Pins |  |
| GET | `/api/surf-videos` | Fresh Surf Videos |  |
| GET | `/api/swim-league` | Swim League |  |
| GET | `/api/swim-league/rank` | Swim League Rank | country, region |
| GET | `/api/swim-scores` | Swim Scores |  |
| GET | `/api/swim-time` | Best Swim Time | lat, lon |
| GET | `/api/tides` | Tides | lat, lon, day |
| GET | `/api/top-towns` | Top Towns Api |  |
| GET | `/api/towns/{town}` | Town Page |  |
| GET | `/api/travel` | Travel | from_lat, from_lon, to_lat, to_lon |
| GET | `/api/trending` | Trending |  |
| POST | `/api/upload` | Upload |  |
| GET | `/api/users/suggestions` | Suggestions |  |
| GET | `/api/users/{handle}` | Get Profile |  |
| POST | `/api/users/{handle}/follow` | Follow |  |
| DELETE | `/api/users/{handle}/follow` | Unfollow |  |
| GET | `/api/users/{handle}/waves` | User Waves | tab, before |
| GET | `/api/visitor-photos/{pid}/image` | Visitor Photo Image | token |
| GET | `/api/walk-of-the-day` | Walk Of The Day |  |
| GET | `/api/walk-route/{rid}` | Walk Route | lat, lon |
| GET | `/api/warmest-beach` | Warmest Beach |  |
| GET | `/api/warmest-league` | Warmest League |  |
| GET | `/api/water-league` | Water League | kind |
| GET | `/api/watersports-league` | Watersports League |  |
| GET | `/api/watersports-near` | Watersports Near | lat, lon |
| GET | `/api/watersports-pins` | Watersports Pins |  |
| GET | `/api/wave-grid` | Wave Grid |  |
| POST | `/api/waves` | Create Wave |  |
| POST | `/api/waves/counts` | Wave Counts |  |
| POST | `/api/waves/scene` | Share Scene |  |
| POST | `/api/waves/tide-card` | Share Tide Card |  |
| GET | `/api/waves/{wave_id}` | Get Thread |  |
| DELETE | `/api/waves/{wave_id}` | Delete Wave |  |
| POST | `/api/waves/{wave_id}/bookmark` | Save Wave |  |
| DELETE | `/api/waves/{wave_id}/bookmark` | Unsave Wave |  |
| POST | `/api/waves/{wave_id}/ripple` | Ripple |  |
| DELETE | `/api/waves/{wave_id}/ripple` | Unripple |  |
| POST | `/api/waves/{wave_id}/shell` | Shell |  |
| DELETE | `/api/waves/{wave_id}/shell` | Unshell |  |
| GET | `/api/weather` | Weather | lat, lon |
| GET | `/api/webcams-map` | Webcams Map | s, n, w, e, z, category |
| GET | `/api/weekend` | Weekend Forecast | slugs |
| GET | `/api/wreck-of-the-day` | Wreck Of The Day |  |

</details>

---

## 10. Outside APIs and services

**Last updated: 2027-01-01 21:53 UTC**

> **Contributors:** when you add, remove or change an outside API or service, update this table **and** the "Last updated" date and time above (UTC) in the same commit.

| Service | What Tide uses it for | Key needed | Limits to know |
|---|---|---|---|
| [Open-Meteo Forecast](https://open-meteo.com/) | weather, sunshine, rain-triggered sewage alerts, best sunny day | no | 10,000 calls/day (free, non-commercial) |
| [Open-Meteo Marine](https://open-meteo.com/en/docs/marine-weather-api) | waves, swell, sea temperature, surf ratings and safety | no | 10,000 calls/day |
| [Open-Meteo Geocoding](https://open-meteo.com/en/docs/geocoding-api) | town search | no | 10,000 calls/day |
| [NOAA Space Weather](https://www.swpc.noaa.gov/) | aurora chance | no | fair use |
| [OpenStreetMap Overpass](https://wiki.openstreetmap.org/wiki/Overpass_API) (3 public servers) | naturist beaches, food, toilets, watersports, access, lakes | no | a few slots per visitor IP; busy at peak times |
| [Nominatim](https://nominatim.org/) | place lookups, beach seeding | no | max 1 request/second |
| [Photon (Komoot)](https://photon.komoot.io/) | beach and town search | no | fair use |
| [OSRM routing](https://routing.openstreetmap.de/) | drive times | no | fair use |
| [BigDataCloud](https://www.bigdatacloud.com/) | visitor's nearest town | no | client-side free tier |
| [Wikimedia Commons](https://commons.wikimedia.org/) | beach photos, photo of the day, bonus and skinny-dipping photos | no | polite rate; "too busy" at peak |
| [Wikipedia](https://en.wikipedia.org/api/rest_v1/) | beach summaries, facts, fun facts | no | 200 requests/second |
| [Wikidata](https://query.wikidata.org/) | beach facts, European beaches, naturist and LGBT+ tags | no | 60 s of query time per minute |
| [Openverse](https://api.openverse.org/) | naturist photos per beach | optional (registered app) | anonymous: about 1,000/day |
| [iNaturalist](https://api.inaturalist.org/) | wildlife seen at beaches | no | about 60 requests/minute |
| [Google News RSS](https://news.google.com/) | beach news | no | fair use |
| [EEA bathing water](https://www.eea.europa.eu/en/topics/in-depth/bathing-water) | European water quality | no | — |
| [SEPA](https://www.sepa.org.uk/environment/water/bathing-waters/) | Scottish water quality | no | — |
| [Beaches.ie](https://www.beaches.ie/) | Irish water quality | no | — |
| [DAERA](https://www.daera-ni.gov.uk/) | Northern Ireland water quality | no | — |
| Water company storm-overflow feeds (ArcGIS) | live sewage spills: Thames, Southern, South West, Wessex, Anglian, Severn Trent, United Utilities, Yorkshire, Northumbrian, Dŵr Cymru, Scottish Water | no | fair use |
| [YouTube Data API](https://developers.google.com/youtube/v3) | surf videos, weekly big-wave feed | `YOUTUBE_API_KEY` | 10,000 units/day (a search costs 100) |
| [Windy Webcams](https://api.windy.com/webcams) | beach webcams | `WINDY_API_KEY` | per-plan; reported in response headers |
| [Stripe](https://stripe.com/) | donations | `STRIPE_SECRET_KEY` | — |
| Emergent AI (Claude) | beach summaries, photo checks, scenic photo picks | `EMERGENT_LLM_KEY` | Tide caps photo checks at 300/day |
| Emergent email (Resend) | alerts, weekly digest, confirmations | `EMERGENT_EMAIL_KEY` | — |
| Emergent object storage | visitor photo uploads | `EMERGENT_STORAGE_KEY` | — |
| [Google Search Console](https://search.google.com/search-console) | weekly search insights, sitemap submission | connector | 1,200 queries/minute |
| [IndexNow](https://www.indexnow.org/) | tells Bing and others about new pages | `INDEXNOW_KEY` | 10,000 URLs per request |
| [Instagram](https://developers.facebook.com/docs/instagram) / [Facebook](https://developers.facebook.com/) | beach photos, sign-in | `INSTAGRAM_APP_ID`, `META_APP_ID` + secrets | per Meta app limits |
| [Trustpilot TrustBox](https://business.trustpilot.com/) | reviews strip on every page | no (business ID in page) | — |
| [MongoDB](https://www.mongodb.com/) | database for everything | `MONGO_URL`, `DB_NAME` | — |

Most data is fetched on first visit and cached in MongoDB, so outside services are only called again when the cache expires.
