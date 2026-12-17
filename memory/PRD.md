# Tide — PRD

## Original problem statement
"create an alternative brand of X based around C and please do the backend in Python and frontend in Typescript"
Interpreted (approved plan): X = Twitter, C = the sea → "Tide", an ocean-themed short-post social network.

## Architecture
- Backend: FastAPI (Python) + MongoDB (motor), `/app/backend/server.py`, storage client `/app/backend/storage.py` (Emergent Object Storage, app prefix `tide/`).
- Frontend: React 19 + TypeScript (CRA/craco, strict tsconfig), Tailwind, Radix Dialog, sonner, framer-motion. Pages in `src/pages/*.tsx`, components in `src/components/*.tsx`.
- Auth: Emergent-managed Google sign-in, httpOnly `session_token` cookie (7 days).

## Personas
Sailors, surfers, divers, beach-goers, marine-life fans and coastal communities.

## Implemented (Dec 2026)
- Google sign-in, onboarding (handle, name, bio, avatar)
- Profiles with avatar + cover upload, counts, Waves/Echoes tabs, edit profile
- Waves (280 chars + optional photo), Open Sea and My Harbor feeds with pagination
- Shell (like), Ripple (repost, shown in My Harbor), Echo (reply), threads
- Follow/unfollow, suggestions, search people and waves/#hashtags
- Sink (soft delete) own waves
- Sample accounts and Waves (labelled "Sample account") seeded on startup
- Fixes after first test run: CORS credentials, sign-out at all widths, sunk new waves hidden, follow state in search

## Backlog
- P1: Notifications, bookmarks, trending hashtags, quote-ripples, edit handle
- P1 (from review): hide Echoes of sunk waves, restrict unpublished/deleted photo access, thread navigation race, OAuth state check
- P2: DMs, Reefs (communities), moderation/reporting, admin area
