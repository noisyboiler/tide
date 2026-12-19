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
- Instagram window (Dec 18 2026): each signed-in user connects their own Instagram Business/Creator account (Instagram API with Instagram Login, owner's Meta app keys INSTAGRAM_APP_ID / INSTAGRAM_APP_SECRET), sees a grid of their own posts, can load more and disconnect. Tokens stored encrypted per user (`instagram_accounts`), one-time state (`instagram_states`). Code: backend/instagram.py, frontend/src/components/InstagramDialog.tsx
- Landing copy: "the social sea for everyone", lowercase "join the tide." (landing shows only when signed out)
- Dec 18 2026: Share to Tide (Instagram post → Wave with photo + caption), Instagram badge on profiles, Notifications page (follow/shell/echo, unread badge, polled every 30s), Trending Currents (top hashtags last 24h; sidebar + Search page on mobile), "for juliette" top-right text
- Security: all POST/PATCH/DELETE /api calls need header X-Tide-Client: web (blocks cross-site form posts); Instagram callback must match the signed-in user; Instagram expiry returns 409 (not 401)

- Email alerts (Dec 18 2026): Emergent managed email (backend/emailer.py + email_guard.py), sender 'Tide'; sent on new follow or echo, max one per recipient per 10 min, skipped for sample accounts; on/off switch on Notifications page (users.email_alerts). Links only when request Origin matches the app host.
- Landing page: all text lowercase, no full stops ("the social sea", "the sea is talking", "join the tide")

- Treasure Chest (Dec 18 2026): private saved waves (bookmarks collection), gem button on every wave, /treasure page
- Weekly digest: platform cron .emergent/crons.yml 'weekly-digest' Sundays 09:00 UTC -> POST /api/cron/weekly-digest (Bearer WEBHOOK_CRON_SECRET in backend/.env), top 3 waves + new followers + trending tags of the week, skips inactive users, one per ISO week, paced 65s per send; Weekly digest switch on Notifications page
- Landing rotating background: 500 credited Wikimedia Commons coastal photos (backend/coastal_images.json, GET /api/backgrounds), 'next view' arrow button bottom-right, position remembered per browser

- Landing background controls: shuffle (random of 500), auto-rotate every 20s with pause/resume (remembered per browser)
- Coastal profile covers: Edit profile > 'Pick a coastal photo' grid of the 500 photos (+ Surprise me); PATCH /api/me coastal_banner validated against the list; photo credit shown on the profile cover

- Photo map + Cover of the Week: coastal_images.json enriched with lat/lon (441/500) and descriptions from Commons; /world-map.png (equirectangular) with dot for the current landing photo; GET /api/cover-of-the-week picks one photo per ISO week, shown in sidebar (and on mobile Explore); 'next view' text removed, arrow only

- Meta (Facebook) login (Dec 18 2026): backend/facebook_auth.py server-side code flow (state cookie + one-time oauth_states, debug_token app check, appsecret_proof), links by facebook_id then email, issues same session_token cookie; needs separate Consumer Meta app keys META_APP_ID / META_APP_SECRET; button hidden until configured; landing shows auth_error toasts
- 'join the tide' -> 'follow the tide'

- Privacy policy (/privacy), data deletion page (/data-deletion) with self-serve 'Delete my account' (DELETE /api/me: removes personal data, soft-deletes waves/files), footer links on landing + sidebar
- Coast map (/map): full-screen equirectangular map, dot per located photo, zoom 1-4x, random, photo panel with story/credit
- Regional coastal photos: curated Dorset/Jersey/Cornwall sets (location-verified by bounding box) in coastal_images.json 'region'; signed-in uploads via POST /api/coastal-photos (region + place required, optional GPS); GET /api/coastal-photos?region=; cover picker filters All / Near me (geolocation, sorted by km) / hover Region menu; shared uploads usable as anyone's cover

## Backlog
- P1: Notifications, bookmarks, trending hashtags, quote-ripples, edit handle
- P1 (from review): hide Echoes of sunk waves, restrict unpublished/deleted photo access, thread navigation race, OAuth state check
- P2: DMs, Reefs (communities), moderation/reporting, admin area

## Dec 18 2026 — Live waves, sharing, My Space, map restored
- Open Sea checks for new Waves every ~12s and shows a "new waves rolling in" pill
- Share menu on each Wave (copy link, X, Facebook, WhatsApp, Telegram, LinkedIn, Reddit, email, native share); reposts (Ripples) kept
- Photo reply button on Waves for signed-in sailors
- My Space tab: private notes visible only to their owner (checked: other users get 0 notes and 404 on delete)
- Landing location map restored next to the arrow; coordinates added to photo credit
- Not yet run through the full testing agent
- Pinned notes in My Space (pinned first, owner-only; others get 404)
- Live Echo/Ripple/Shell counts: lists refresh counts every 10s via public POST /api/waves/counts (max 100 ids)
- Signed-in layout: full-screen backdrop of the user's chosen cover (fallback: Cover of the Week), social panel (nav+feed+sidebar) glass panel on the right; nav icons-only below 2xl, sidebar from xl
- Landing map click opens photo info card (PhotoInfoCard.tsx)
- Signed-in panel default = slim 10vw MiniRail (nav icons, compose, mini Open Sea feed, 20s refresh); edge chevron or any click expands to full panel (nav+480px feed; sidebar only >=1800px); state in localStorage tide:panel-full
- Change scene button (bottom-left) picks random catalog photo -> PATCH /me coastal_banner
- Favourite scenes: users.fav_scenes (max 50, validated coastal urls); POST /api/me/fav-scenes and /remove; change scene cycles favourites when any besides current
- Scene credit opens PhotoInfoCard (title, story, coords map); Instagram button in MiniRail
- Share this view: POST /api/waves/scene {url,text} -> wave with image_url + scene meta; WaveCard renders SceneAttachment (place, coords, map pin)
- Scene of the day: GET /api/me/scene-of-the-day?day=YYYY-MM-DD deterministic per user+local day; greeting card with make-it-my-cover / dismiss (localStorage tide:sotd)
- Favourites strip of thumbnails above scene controls; tap to jump
- for juliette moved top-left; arrow replaces change-scene pill; tide cursor 6px
- LeftFeeder: quiet 4 latest Open Sea waves on left of scenery (lg+), 70% opacity, 30s refresh, click opens full panel
- LeftLinks (waves/shells/ripples/my harbor) above LeftFeeder in fixed left column (lg+); new private pages /shells and /ripples via GET /api/me/collected?kind=shells|ripples
- Calm mode: moon button in scene controls sets data-calm on app shell; .calm-hide elements fade out; mousemove/keydown/touch/wheel (after 700ms) restores
- Auto calm after 60s idle; calm slideshow every 30s through favourites (else random catalog), not saved, crossfade; sea sounds via Web Audio synthesized brown-noise swells (lib/seaSounds.ts), toggle in controls (localStorage tide:sea-sounds, default on)
- Calm clock: CalmClock.tsx shows date (time removed per user) + today's high/low tides for the scene location while calm; GET /api/tides?lat&lon (Open-Meteo marine sea_level_height_msl, in-memory cache per day)
- eigengrau.life subtle link: landing footer + bottom of MiniRail
- QA accounts removed (remove_qa_accounts on startup)
- Tide patterns for all visitors: /api/tides now public, returns hourly levels + events + utc offset; TideCurve.tsx sparkline with now-dot under landing map, signed-in scene map, photo info card and calm mode
- Your location: lib/location.ts (permission query, auto-ask once via tide:geo-asked, ~10km rounding, memory only); blue you-dot on every PhotoMap; LocationPrompt (show my location / blocked) under landing tides + signed-in controls; NearYouTides in photo card + calm; privacy policy updated
- Moon phase (lib/moon.ts, MoonPhase.tsx) beside tide times on main tide curves (nearest-view button later removed per user)
- Sign out button added to bottom of MiniRail (mini-logout-btn)
- Location spelled out: lib/place.ts reverse-geocodes via BigDataCloud client API (browser, ~1km rounding for names); 'you're in Town, Region, Country' via LocationPrompt (landing above buttons, signed-in controls); photo card shows spelled place (looked up only when card opens); privacy updated
- Nearest beach: GET /api/nearest-beach (Photon komoot, natural:beach, nearest by haversine, cached) + NearestBeachButton popover with directions; landing + signed-in
- Close X on floating features via Dismissible (lib/hidden.ts, localStorage tide:hidden); 'show hidden (n)' in landing footer + MiniRail; location line now just place name
- Sunrise/sunset in /api/tides (Open-Meteo forecast daily) shown with icons on main tide curves; beach card shows water temp, wave height/period (Open-Meteo marine current), beach cache per hour
- Tide times search: GET /api/places?q (Open-Meteo geocoding, cached) + TideSearch.tsx popover (debounced search, pick place -> TideCurve with tides/sun/moon, inland message); landing + signed-in controls
- Week-ahead tides: /api/tides?day=0..6 (7-day Open-Meteo fetch cached per day, per-day events + sunrise/sunset + dates); TideSearch day chips, arrows, swipe; now-dot only today; moon per day with narrower phase names
- Saved tide spots: users.tide_spots (max 12) POST /api/me/tide-spots and /remove; guests in localStorage tide:spots; pin in TideSearch result, pinned chips when search empty
- Swim rating on beach card: <0.5m calm, <1.25m choppy, else rough
- Centre beach search (BeachSearch.tsx) on landing (top centre) + signed-in scenery; GET /api/beaches?q[&lat&lon] via find_beaches(): Photon first, Nominatim fallback (1 req/s lock, UA); nearest-beach uses same fallback. Selecting sets focus place (lib/focusPlace.ts) -> FocusMap swaps map pin + tide curve to that beach, x to clear
- Upstream errors now 503 (Cloudflare masks 502 with HTML)
- Landing feature grid lg:mr-[360px] to clear bottom-right controls
- Beach photos: choosing a beach sets background to nearest catalog photo within 25km (landing goTo + rotation held while focused; signed-in temporary override, cover unchanged) via lib/geo.ts nearestPhoto
- Best swim time: GET /api/swim-time (Open-Meteo hourly wave_height + cached tides; daylight hours, lowest waves + small low-tide penalty; tomorrow if none left) shown in FocusMap card + nearest beach card (BestSwimTime.tsx)
- Beach Waves: GET /api/beach-waves?lat&lon (member) — latest 3 top-level Waves whose scene or tide_card is within 25km; shown in a small 'waves near here' card beside the chosen beach's tide card (signed-in, BeachWaves.tsx)
- Share Tide Card: POST /api/waves/tide-card {name,area,lat,lon} stores a frozen snapshot (levels, highs/lows, sunrise/sunset, best swim) on the Wave as tide_card; rendered by TideCardAttachment.tsx in WaveCard; one-tap 'share as a wave' button (ShareTideCardButton.tsx)
- Copy: landing tagline 'tide times, short posts and lovely beaches'; headline 'the sea is calling you'; 'one tap to swim, no passwords to remember'
- SEO (Dec 18 2026): index.html title/description/canonical (https://tidetimes.world), Open Graph + Twitter cards, JSON-LD WebSite+WebApplication, favicon.svg, crawler-readable noscript text; public/robots.txt (disallows /api and private routes) + sitemap.xml (/, /map, /privacy, /data-deletion); lib/seo.ts usePageMeta sets per-page title/description/canonical on Landing, /map, /privacy, /data-deletion
- Signed-in landing headline now 'the sea is calling'
- Beach Pages (Dec 18 2026): db.beaches {slug,name,area,lat,lon} (unique slug + lat/lon); every beach returned by /api/beaches search or /api/nearest-beach is remembered with a slug; startup seeds FAMOUS_BEACHES (name+area checked) via Nominatim. GET /api/beach-pages (index), GET /api/beach-pages/{slug} (beach + sea conditions + photos within 40km), GET /api/sitemap-beaches.xml (allowed in robots.txt, listed as Sitemap). Frontend /beach/:slug (BeachPage.tsx: per-page title/description/canonical + Beach JSON-LD, 7-day tides, best swim, sea temp/waves, nearby photos, signed-in nearby Waves, 'see it on the sea') and /beaches (BeachesIndex.tsx grouped by country); links from focus chip, nearest-beach card and landing footer
- Google Tag Manager GTM-NDHFZL8Z installed in public/index.html (official head snippet + gtag stub + body noscript iframe); verified container loads in preview. No cookie consent banner yet.
- Analytics events to GTM dataLayer via lib/track.ts: beach_search {search_term, results_count}, beach_select {beach_name, beach_area}, sign_up {method} (onboarding complete), share_tide_card {beach_name}; no personal data sent
- Privacy policy updated: Google Tag Manager/analytics cookies, tracked moments, beach searches create public beach pages, Open-Meteo/OpenStreetMap; removed 'no tracking cookies' claim
- Beach pages: beach_page_view {beach_name, beach_area, beach_slug, country} once per beach; ShareBeachButton (native share on touch devices, else menu WhatsApp/X/Facebook/Email/Copy link) fires share_beach_page {beach_name, beach_slug, method}; privacy policy mentions these
- SIGN-IN REMOVED (Dec 18 2026, user choice 'No sign-in at all' + 'Start everyone fresh'): SIGN_IN_CLOSED flag in server.py (all member endpoints 401, /auth/session 410, Facebook router unmounted, weekly digest skipped); Google/Facebook buttons, feature boxes, AuthCallback and signIn helpers removed; landing CTAs now 'browse beaches' + 'coast map'; privacy + data-deletion rewritten (deletion by email to noisyboiler@googlemail.com). Old user data kept, not deleted. Signed-in UI code remains but is unreachable.
- Popular beaches: POST /api/beach-pages/{slug}/view (once per browser session), /api/beach-pages returns popular (top 6 by views), shown as 'most visited' on /beaches
- Beach link previews: GET /api/share/beach/{slug} server-renders OG/Twitter tags (beach name, description, nearest catalog photo within 40km) then redirects to /beach/{slug}; ShareBeachButton shares this URL; robots allows /api/share/
- Coast map: photo panel shows nearest beach (via /api/nearest-beach, remembered with slug) linking to /beach/{slug}
- Contact link 'contact: noisyboiler@googlemail.com' (mailto) in landing footer and legal page footers
- Full-screen photo viewer (components/Lightbox.tsx): scroll-snap carousel with swipe/wheel/arrow keys/prev-next buttons, counter, caption + credit, 'exit full screen' button and Esc. Used on beach page photos and coast map panel photo (map viewer cycles through all map photos)
- Lightbox slideshow: play/pause button (and Space), 5s per photo with progress bar and gentle zoom drift, loops (jumps back to first), respects reduced motion
- Full-screen viewer now only scrolls through photos within 5km (BEACH_KM) of the selected beach (beach page: by backend km; coast map: around the nearest beach found for the tapped photo, else the photo), always including the tapped photo
- More beach photos: backend/scripts/fetch_beach_photos.py pulls geotagged, freely-licensed (CC/PD) landscape JPEGs from Wikimedia Commons within 2.5km of each db.beaches entry; 82 curated added to coastal_images.json (542 -> 624). Backup of the old catalog was /tmp only.
- Coast map beach pins (coral, from /api/beach-pages lat/lon) linking to /beach/{slug}
- Lightbox slideshow sea sounds (lib/seaSounds startSea/stopSea) with mute button + 'm' key, remembered in localStorage tide:slideshow-muted
- tidyTitle strips '- panoramio ...' and short '(n)' suffixes
- Photos for every beach: backend/beach_photos.py commons_photos_near (Wikimedia Commons geosearch 2.5km, CC/PD landscape JPEG >=1400px, colimit=max, SKIP/BLOCKED words, title must mention beach name or a coastal word). New beaches (remember_beaches insert) spawn fetch_photos_for(slug) -> db.beach_photos {slug, photos}; beaches.photos_fetched/photo_count flags; startup backfill_beach_photos for beaches without the flag. Beach page merges stored photos (up to 12, sorted by km).
- Beach of the day: GET /api/beach-of-the-day?day=YYYY-MM-DD (deterministic sha256(day) pick of a beach that has a photo within 5km or stored photos; cached per day); BeachOfTheDay.tsx card on landing (photo, name link, tide curve, best swim)
- Beaches nearby: GET /api/beach-pages/{slug}/nearby (OSM beaches within the viewbox + known db beaches, 0.3-40km, generic names skipped, 6 nearest, remembered as beach pages -> photo fetch; cached per slug per day); NearbyBeaches.tsx row on BeachPage under photos
- Landing eyebrow 'the social sea' -> 'tides and beaches, worldwide'
- Nearby swim badges: /beach-pages/{slug}/nearby now hourly-cached with wave_height + rating (calm/choppy/rough via sea_conditions); NearbyBeaches shows coloured badge
- Coast map filter all/beaches/photos (map-filter-*)
- Country pages /beaches/:country (CountryBeaches.tsx, countryOf/countrySlug; filter of /api/beach-pages; search box; lazy today's tides per row via IntersectionObserver + tidesFor); BeachesIndex country headings link there; sitemap-beaches.xml includes /beaches/{country}
- OPEN ISSUE: canonical/sitemap/OG URLs use https://tidetimes.world which currently fails SSL; live domain is tide.cool
- Main address switched tidetimes.world -> tide.cool everywhere (canonical, OG, JSON-LD, robots, sitemaps, seo.ts, BeachPage); alternateName removed
- GET /api/calmest?slugs=a,b (max 60, hourly cached_conditions, min wave height); CalmestBeach card on country + region pages
- Region pages /beaches/:country/:region (region = 2nd-to-last area part); country pages list region chips; sitemap includes country/region URLs
- Weekend swim forecast: GET /api/weekend?slugs= (max 40; hourly-cached 7-day hourly wave_height, 9-18h daytime mean per date; next Sat+Sun; top 3 per day); WeekendForecast card on country/region pages
- Calmest near me: GET /api/calmest-near?lat&lon (Nominatim 'beach' bounded ~60km box + known beaches, <=60km straight-line, up to 30 candidates, min wave height; remembers beach); CalmestNearMe popover button on landing (asks location), tracks calmest_near_me
- Beach page breadcrumbs (beaches > country > region) + BreadcrumbList JSON-LD
- Beach of the day now persisted in db.beach_of_day (unique day) so it doesn't change on restarts/new beaches; tidesFor no longer caches failures
- Sea temperature map: GET /api/beach-temps (all beaches up to 500, hourly cached via cached_conditions) ; ExploreMap pins coloured by TEMP_SCALE (<10 blue, 10-15 teal, 15-20 green, 20-25 amber, 25+ coral, grey no reading), hover label shows °C, TempLegend bottom-left when pins visible
- Beaches index: 'warmest water today' top 6 by /api/beach-temps (warmest-beaches section)
- Removed the 'your location' chip (LocationPrompt) from landing (RotatingBackground) and signed-in scenery (SceneryBackdrop); location now only requested via 'calmest near me' (and auto-ask in lib/location init)
- Perfect swim score: GET /api/swim-scores (0-100 = 40% warmth scale(10-26C) + 40% small waves (1-scale 0.3-2.5m) + 20% daylight hours from latitude/date scale(8-14h)); BeachesIndex 'perfect swim score' top 6, max 2 per region, ring + breakdown
- Swim score shared: swim_score(temp, wave, light) in server.py; week_forecast() hourly wave+SST daytime means (WEEKEND_CACHE {waves,temps}); GET /api/beach-pages/{slug}/swim -> {current, days[7]}; components/SwimScore.tsx (ScoreRing, scoreColour, BeachSwimScore with 7-day 'best days ahead', top 2 highlighted) in BeachPage swimming card; BeachesIndex reuses ScoreRing; ExploreMap legend has sea temperature / swim score toggle (map-colour-temp/score)
- Sitemaps: public/sitemap.xml is now a sitemap index -> /sitemap-pages.xml (static pages incl /sitemap) + /api/sitemap-beaches.xml; robots.txt lists only /sitemap.xml. HTML site map page /sitemap (SiteMap.tsx: pages, countries > regions > beaches), linked from landing footer, legal footer, beaches index
- Jersey coasts: COAST_SEEDS['jersey-2026-12'] (20 curated beaches with parish areas, coords from OSM natural=beach) seeded once via seed_coasts() at startup, tracked in db.seed_runs; photos auto-fetched. Add new coast batches by adding a new run key.
- BOX_SEEDS (run-once via db.seed_runs, at startup): channel-islands-2026-12 (Guernsey/Sark/Herm/Alderney boxes; island label forced into area as '<town>, <Island>, Guernsey'), cornwall-2026-12 (0.15deg tiles, natural=beach, area must contain Cornwall), cornwall-coves-2026-12b (q='bay', type bay, name contains 'cove', relabelled Cornwall if lon < -4.5). Preview: Cornwall 225 beaches, Guernsey bailiwick 47. nominatim_beaches has types param.
- TideRange.tsx on beach pages: daily range (max-min sea level) for selected day + 7-day bars, spring/neap label, model-estimate disclaimer
- Devon: BOX_SEEDS devon-2026-12 + devon-coves-2026-12; RELABEL list (Cornwall lon<-4.5, Devon -4.5..-2.95) for England-only cove areas. Preview: Devon 139, Cornwall 225
- Low tide walks: GET /api/beach-pages/{slug}/low-tide -> Overpass bbox (~3km) query for tidal=yes paths + named rocks/reefs/islets/islands, cached permanently in beaches.low_tide (failures not cached); OVERPASS_URLS fallback (maps.mail.ru first; overpass-api.de unreachable from preview). LowTideWalks.tsx card shows only if tidal paths or 7-day max range >= 4m; lists places, lowest low of the week, safety warning
- RegionMap.tsx: dependency-free web-mercator tile map (OSM standard tiles with CSS dark filter, attribution) with pins on region pages. CARTO tiles now need an API key. OSM tile policy: fine for light use; for heavy traffic switch to a paid tile provider
- 'for juliette' (App.tsx) now always on top: z-[2147483647], light #E0F2FE/90 with dark text-shadow; Lightbox top controls moved to top-7/top-8 to clear it
- Dorset (27) + Somerset (5 + North Somerset 3) via BOX_SEEDS dorset/somerset (+coves); RELABEL now (region, lat0, lat1, lon0, lon1)
- Region map pins coloured by swim score (+legend)
- Famous tidal walks: lib/tidalWalks.ts (St Michael's Mount, Elizabeth Castle, Seymour Tower, Burgh Island, Lihou; each_side hours + official links), components/TidalWalks.tsx (7-day windows from model low tides, dark flag from sunrise/sunset), page /tidal-walks, cards on beach pages within 4km
- solar_times() fallback when Open-Meteo sunrise fetch fails (was caching None)
- API budget: cached_conditions/week_forecast keyed by sea_cell (0.05deg) + 3-hour slot -> ~1.5k Open-Meteo calls/day instead of ~12k (free limit 10k/day)
- Upstream protection: once(key, factory) shares in-flight fetches (tides, sea conditions, week forecast); failures not cached; tides week persisted in db.tide_cache (cid unique) and stale week served (future days only) if Open-Meteo errors/429. Seen 429s in preview after heavy testing/seeding.
- Charmouth Beach added via COAST_SEEDS 'extra-2026-12a' (entries may give a full area string); not tagged natural=beach in OSM
- Beach search always visible: landing + scenery search no longer Dismissible; FloatingSearch (App.tsx) fixed bottom-centre on /beach*, /map, /tidal-walks, /sitemap, /privacy, /data-deletion; BeachSearch go prop navigates to /beach/{slug} with results opening upward
- /api/beaches search now returns matching known db beaches first (name/area regex per word), deduped by slug, and still works if Nominatim fails
- Search shows beach images: /api/beaches results include photo (beach_cover: catalog within 5km or stored beach photos; results cached only if every row has a photo); BeachSearch rows show thumbnails; Landing useBeachSlides(focus) cycles the chosen beach's own photos (<=5km, from /beach-pages/{slug}, one retry after 8s for freshly fetched beaches) as background every 8s
- Landing headline (landing-headline) shows the searched beach's name while one is chosen, with the browser tab set to '<beach> tide times · tide'; both reset when the beach chip is cleared
- Dec 18: search rows show bigger photo + 2 extra thumbs + swim-safety badge (SafetyBadge; danger >=1.25 m waves, warn choppy/cold <12°C); safety also on beach page + landing. Photos re-fetched for every beach (PHOTOS_VERSION=2): Commons candidates filtered (landscape, no people keywords) then AI-ranked by claude-sonnet-5-5 via EMERGENT_LLM_KEY (score>=6 kept, quality field); backfill runs at startup (also on prod after republish). Beach of the Day: 'another' refresh button (/api/beach-of-the-day/another); card switches to 'your search' showing the searched beach. Fixed cached search losing safety; beach page uses cached_conditions for consistent warnings.
- Open review findings (iteration_5): tidal-walk windows don't check low-tide height / darkness / midnight date; UTC-midnight tide cache day; community-upload /api/files needs session (broken for public); seed boxes marked done after failure; 40 km gallery radius on beach page
- Dec 18: /api/files serves non-deleted coastal_photos (shared beach photos) publicly without session (Cache public); all other uploads still need a session (401 while sign-in closed). Search/landing/Beach-of-Day gallery (beach_gallery) includes shared photos within 5 km first. Conditions cache slot now hourly. Missing forecast -> safety level 'unknown' ('swim conditions unavailable · check local signs'). Landing Next button cycles the searched beach's slides. QA fixture photos (qa_fixture: true) soft-deleted after testing.
- Dec 18 (late): Scotland: resumable polite OSM box sweep (3s gap, 10-min pause on 429/503/629, stops & resumes on failure) + Aberdeen Beach seed. Europe: Wikidata SPARQL per country (EUROPE list, 35 countries; Turkey/Russia excluded), dedupe vs existing (is_known_beach), ~7.8k new; new beaches auto_photos=True (no AI ranking). Scale: country_slug/region_slug on beaches; /beach-pages summary (countries/regions/popular/total) or ?country=&region= items; /beach-pins?grid= thinned map pins; sea_grid collection (0.5 deg cells, refresh 40 per 10 min) feeds /beach-temps, /swim-scores (keyed by cell, frontend gridKey) and /beach-highlights; paged sitemap (?page=). SafetyBadge danger larger + pulsing. Headline 'the sea is calling'. Rugged logo (rock headland, breaking wave, chop) + favicon.
- Open: OSM Nominatim rate-limits bulk sweeps (629); Wikidata coverage thinner than OSM for some countries (France 568, Croatia 66); Turkey/Russia not imported; country API returns up to 8000 rows without paging; map shows one pin per grid cell.
- Dec 18 (night): /beach-pages/{slug}/calmer (<=40 km, up to 30 sea cells, waves < min(1.25, this beach); 503 if all readings fail; not cached on partial failure) + CalmerNearby card on beach page & landing for danger beaches. Turkey (East Thrace via european_turkey line test) + Russia (lon<=60) via Wikidata. France/Croatia OSM fill runs (osm_fill_cells.json, 0.125 deg boxes, 20 s gap) after Scotland. Landing subtitle 'tide times and beautiful beaches' removed (kept in page titles). Preview has 1 Asian Turkish row (yenikoy-beach-bursa-province) from before the filter; not deleted.
- Dec 18: Italy OSM fill (italy-osm-2026-12, 1052 boxes of 0.125 deg incl. Sicily/Sardinia, 20 s gap) placed first in BOX_SEEDS; Scotland resumes after from its checkpoint (box 126/567).
- Dec 19: Coast map (/map) rebuilt on Leaflet (leaflet 1.9.4, react-leaflet 5): drag/scroll/pinch, zoom 2-17, darkened OSM tiles (.tide-map filter), photo dots as CircleMarkers, beach pins as divIcons (.tide-pin, count badge for grouped pins) loaded per viewport via /beach-pins?grid=&s=&n=&w=&e= (grid by zoom: pinGrid; limit 2500, area included), pin popup (map-pin-popup, map-pin-open-link, map-pin-zoom-btn), locate-me (map-locate-btn), random photo flies there, custom zoom buttons. Mobile layout: header wraps, legend above global search.
- Dec 19: Map pins navigate straight to /beach/{slug} (hover Tooltip map-pin-tip, no popup); map view kept in URL (?lat=&lon=&z=, replace) so Back returns to the same view; beach page mini-map is a link (beach-page-map-link) to /map?lat&lon&z=12.
- Dec 19: Map search (MapSearch.tsx, /api/map-search: stored beaches by name, then name+town words, then area; towns via Photon, falling back to Nominatim; exact match first) flies map (beach z14, town z12 + labelled marker); floating global search hidden on /map. Wave layer toggle (map-wave-toggle) from /api/wave-grid (0.5 deg sea_grid readings), CircleMarkers sized by zoom, refresh every 15 min, legend map-wave-legend.
- Open (iteration_9): wave shading is per 0.5 deg area (one representative reading); map filter/colour not kept in URL on Back; calmer-nearby looks at 30 nearest areas and doesn't refresh while page open.
- Dec 19: Persistent 'coast map' button (coast-map-fab, App.tsx CoastMapButton) bottom-right on every page except /map. Floating beach search moved to top (sticky bar on mobile, fixed top-centre md+), results open downward. New generic fish logo (Logo.tsx gradient fish, wave stripe, coral bubbles; lowercase 'tide' wordmark) + favicon. SafetyBadge wraps on narrow screens.
- Dec 19: Header links '← coast map ← all beaches' on beach pages (beach-page-coast-map opens /map at the beach, z12) and tidal walks page.
- Dec 19: Map photo dots (and searched-town marker) open the nearest beach page (fallback: photo panel). Landing 'browse beaches' -> 'explore beaches'. All visible 'coast map' -> 'coastal map'.
- Dec 19: Landing button 'calmest near me' -> 'nearest safe swim'.
- Dec 19: coast-map-fab position: home page bottom-left on phones / bottom-24 right on sm+, other pages bottom-right.
- Dec 19: Fish logo animation (index.css .tide-fish-body swim-in on load, swim + bubbles on hover, reduced-motion off). Nearest safe swim card: Google Maps directions button (calmest-near-me-directions, origin = visitor location) + red warning (calmest-near-me-unsafe) when even the calmest beach is danger; /api/calmest-near now returns lat, lon, safety.
- Dec 19: Floating coastal map button removed. EigengrauPlayer (App-level, components/EigengrauPlayer.tsx): 'eigengrau' pill opens small panel with iframe of https://eigengrau.life (its music is generated live in-browser, needs a tap inside); minimise keeps iframe mounted so music continues across pages ('eigengrau playing'); close stops; new-tab link. Pill placement: home bottom-left phone / bottom-24 right desktop, /map top-right under header, else bottom-right.
- Dec 19: Eigengrau reworked: no pill/popup. 'play eigengrau' toggle (eigengrau-btn) in landing footer; lib/eigengrau.ts store; App-level hidden 1px iframe (allow=autoplay) mounts while on, so music continues across pages; stop unmounts. Verified in headless: drone level 0.206, no tap hint.
- Dec 19: Eigengrau toggle moved next to 'tide times' (EigengrauToggle pill in RotatingBackground + SceneryBackdrop); speaker icon appears on hover (muted icon) and stays while playing (pulsing); click toggles hidden iframe on/off. No new-tab links remain (landing footer link removed, MiniRail link is a toggle).
- Dec 19: Eigengrau pill moved to page left on landing (fixed bottom-6 left-4 / sm:bottom-20 left-10). Sea Sound Mix: lib/seaSounds makeSea() (wave-scaled gain/rate/filter, update()), lib/eigengrau store wave; Landing focus + BeachPage set wave_height; SeaMix plays soft waves (loud 0.22) under eigengrau only when music on AND a beach chosen.
- Dec 19: South America via Wikidata (EUROPE list entries 37+: Brazil, Argentina, Chile incl. Easter Island, Peru, Colombia, Venezuela, Ecuador incl. Galapagos, Uruguay, Guyana, Suriname, French Guiana, Falklands) ~1,550 beaches; Wikidata town/region labels now accept en/es/pt/fr/nl; NOT_BEACH filter (salar/salina/laguna/lago/lake/reservoir/embalse). Preview still holds 116 such non-beach rows (0 views) pending user OK to remove.
- Dec 19: Wikidata imports added Asia (34 countries + Asian Turkey/Russia), North America (US incl. Hawaii/Alaska/PR, Canada, Greenland, Bermuda), Mexico/Central America/Caribbean (30 + Guadeloupe/Martinique/Bonaire). Total ~16.8k beaches. 116 non-beach rows (salar/salina/laguna/lago..., 0 views) deleted on user request. Brazil OSM fill (brazil-osm-2026-12, 2264 boxes around known BR beaches, 20 s gap) queued after Italy. Wikidata coverage thin in Japan (79), China (52); many US/Canada rows have country-only area.
- Dec 19: Africa (38 countries + Réunion, Mayotte) and Oceania (16 countries + French Polynesia, New Caledonia, Guam, American Samoa, N. Mariana) via Wikidata; total ~19.9k beaches. Asia OSM lane (ASIA_LANE: Maldives 69, Thailand 194, Japan 839, China 551 boxes of 0.25 deg on Natural Earth 10m coastline cells, 20 s gap) runs in parallel with main lane (Italy -> Scotland -> Brazil -> France -> Croatia). Thin on Wikidata: West/Central Africa, Pacific islands, French Polynesia (0).
- Dec 19: Pacific OSM lane (PACIFIC_LANE: Samoa 14, Tonga 16, Fiji 101, French Polynesia 126 coastline boxes, 20 s) in parallel. /api/country-map (median lat/lon per country, 30-min cache) + CountryCountMap on /beaches (circles sized by count, click -> country page, labels for 1,500+). Leaflet zoom buttons dark styled.
- Dec 19: Beach collections: /api/collections, /api/collections/{surf|family|coves} (1h cache; surf = sea_grid cells wave 1-2.5 m ranked near 1.5 m + period; family = wave <0.5 m & sea >=17 C warmest first; coves = COVE_RE names with photos). sea_grid now stores wave period. Pages /collections/:key (CollectionPage, card grid w/ photo fallback), CollectionCards on /beaches.
- Dec 19: Windy webcams (WINDY_API_KEY backend secret): /api/beach-pages/{slug}/webcams (v3 nearby 15 km, limit 12, active cams with preview+player, beach-category first, top 6, 8-min cache, ?refresh=true, 502 on failure); BeachWebcams on beach page (preview cards, live/timelapse badge, in-page player iframe viewer, Windy attribution, outage message, refetch once on expired image). Fixes iter10: beach page/webcam fetches ignore stale responses, webcam distance 1 decimal under 10 km, nearest safe swim shows warn-level caution.
- Open (iter10): sea grid readings are per 0.5 deg cell (collections/map/wave colours use one representative reading), collections/map don't flag stale readings.
- Dec 19: Webcam map layer (/api/webcams-map bbox beach/coast cams, map-cams-toggle, .tide-cam markers, WebcamViewer shared), Cam of the Day (/api/cam-of-the-day: Windy top-100 popular beach cams, daylight filter, daily hash; CamOfTheDay card under Beach of the Day), per-beach readings (POST /api/beach-readings <=80 slugs, map pins use own temp when <=80 pins, refreshed every 30 min; collections verify each candidate's own reading, area pre-filter widened, cache 20 min). Africa OSM lane (africa-osm-2026-12, 2294 coastline boxes, 20 s) started.
- Open (iter11): map shows area temps when >80 pins in view; nearest-safe-swim card doesn't refresh while open; collection page doesn't auto-refresh.
- Dec 19: Sunset cams: /api/sunset-cams (Windy top-400 popular beach/coast cams, sun_position NOAA-style altitude/hour angle, evening with sun -5..7 deg, west-facing first, 7-min cache) + /sunset-cams page (auto-refresh 8 min, WebcamViewer) + 4th collection card + switch chip on collection pages.
- Dec 19: Sun times on beach pages (/api/beach-pages/{slug}/sun: sunrise/sunset at -0.833 deg, golden hours to/from 6 deg, beach local time via tide timezone offset, polar day/night; SunTimes component above webcams). Sunrise cams: /api/sun-cams?phase=sunset|sunrise (east-facing first for sunrise), /sunrise-cams page (SunsetCams phase prop), switch chip, 5th collection card.
- Dec 19: Moon & night tides: /api/beach-pages/{slug}/moon (synodic phase/illumination, low-precision lunar altitude for moonrise/moonset at +0.13 deg in beach local time, spring_tides within 2.5 days of new/full, night_lows = week low tides before sunrise/after sunset); MoonTides component (SVG phase disc, hemisphere-aware) under SunTimes.
- Dec 19: Ticketmaster events (TICKETMASTER_API_KEY backend secret, NOT YET ADDED by user): /api/beach-pages/{slug}/events (Discovery v2 latlong 25 km, 8 upcoming, 1h cache, 4500/day guard, configured:false without key) + BeachEvents section (hidden when empty/unconfigured, Ticketmaster attribution).
- Dec 19: Ticketmaster dropped (user can't get personal dev account; TICKETMASTER_API_KEY never added, code removed). Events now via AI web search of local websites: POST /api/beach-pages/{slug}/events/search starts background search (claude-sonnet-5-5 + Anthropic web_search max 5, EMERGENT_LLM_KEY, serialized EVENT_LOCK, max 20 queued), results JSON-validated (http url, date >= today) and stored in beach_events (24h TTL, 5-min failure backoff); GET /events returns status none/searching/ready/failed. BeachEvents: 'find events on local websites' button, polling, cards with source site link.
- Dec 19: Home page 'upcoming events near you' (EventsNearMe.tsx, Landing when no search focus). GET /api/events-near?lat&lon -> nearest stored beach within 60 km (db.beaches), reuses BeachEvents (title/className props). 'events near me' button asks location if not granted; hidden if denied/none nearby.
