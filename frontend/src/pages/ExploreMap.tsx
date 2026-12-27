import { SewageLayer, SpillLeagueLayer } from "../components/MapSewage";
import { SurfSchoolLayer } from "../components/MapSurfSchools";
import { WatersportsLayer } from "../components/MapWatersports";
import { SwellLayer } from "../components/MapSwells";
import { CAM_CATEGORIES } from "../lib/camCategories";
import { setNudeMode } from "../lib/secret";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Anchor, ArrowLeft, ArrowRight, CalendarDays, CloudRain, Coffee, Crosshair, Info, Loader2, MapPin, Fish, Shuffle, Thermometer, TreePalm, Video, Waves, X } from "lucide-react";
import L from "leaflet";
import { useSewage } from "../lib/sewage";
import { RouteChip, RouteLines, useWalkRoute } from "../components/MapRoute";
import { CircleMarker, MapContainer, Marker, Popup, Rectangle, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet";
import { directionsUrl } from "../lib/directions";
import { MapHit, MapSearch } from "../components/MapSearch";
import { Cam, WebcamViewer } from "../components/BeachWebcams";
import { RainChip, RainLayer, useRadar } from "../components/RainRadar";
import { AccessKind, AccessLayer } from "../components/MapAccess";
import { NaturistLayer, NaturistCard, NaturistTop, NudeSpot } from "../components/MapNaturist";
import { FoodLayer } from "../components/MapFood";
import { WreckLayer } from "../components/MapWrecks";
import { WILD_KINDS, WildlifeLayer } from "../components/MapWildlife";
import { SharkLayer, SharkPanel, SharkSpot, useSharks } from "../components/MapSharks";
import { EventSpot, EventsLayer, EventsPanel, EventsSearching } from "../components/MapEvents";
import "leaflet/dist/leaflet.css";
import { api } from "../lib/api";
import { gridKey, kmBetween } from "../lib/geo";
import { scoreColour, SwimScore } from "../components/SwimScore";
import { Lightbox } from "../components/Lightbox";
import { tidyTitle } from "../components/PhotoInfoCard";
import { Bg, loadBackgrounds } from "../components/RotatingBackground";
import { formatCoords } from "../components/PhotoMap";
import { usePageMeta } from "../lib/seo";

type Placed = Bg & { lat: number; lon: number; i: number };
const pinGrid = (z: number) => (z <= 3 ? 1.5 : z <= 5 ? 0.5 : z <= 7 ? 0.15 : z <= 9 ? 0.04 : z <= 11 ? 0.008 : 0.001);

interface NearBeach { name: string; area: string; slug?: string; km: number; lat: number; lon: number }
const BEACH_KM = 5;
interface BeachPin { slug: string; name: string; area?: string; lat: number; lon: number; n: number }
const TEMP_SCALE: [number, string, string][] = [[10, "#3B6FD8", "under 10°"], [15, "#22B8CF", "10–15°"], [20, "#34D399", "15–20°"], [25, "#FBBF24", "20–25°"], [Infinity, "#FF6B6B", "25° +"]];
const tempColour = (t?: number) => (t === undefined ? "#577390" : TEMP_SCALE.find(([max]) => t < max)![1]);

const SCORE_SCALE: [string, string][] = [["#FF6B6B", "under 25"], ["#FB923C", "25–49"], ["#FBBF24", "50–74"], ["#34D399", "75 +"]];

const WAVE_SCALE: [number, string, string][] = [[0.5, "#34D399", "under 0.5 m"], [1, "#22B8CF", "0.5–1 m"], [1.5, "#FBBF24", "1–1.5 m"], [2.5, "#FB923C", "1.5–2.5 m"], [Infinity, "#FF6B6B", "2.5 m +"]];
const waveColour = (h: number) => WAVE_SCALE.find(([max]) => h < max)![1];

const CANVAS = L.canvas({ padding: 0.5 });

function WarmLegend() {
  return (
    <div data-testid="map-warm-legend" className="fixed bottom-64 left-4 z-[1000] rounded-xl border border-[#1E3A57] bg-[#0B1724]/90 px-3 py-2 backdrop-blur-md sm:bottom-44">
      <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#8BA2B9]">sea temperature today · Open-Meteo</p>
      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
        {TEMP_SCALE.map(([, c, l]) => <span key={l} className="flex items-center gap-1 font-mono text-[10px] text-[#C9DCEC]"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: c }} />{l}</span>)}
      </div>
    </div>
  );
}

function WaveLegend() {
  return (
    <div data-testid="map-wave-legend" className="fixed bottom-44 left-4 z-[1000] rounded-xl border border-[#1E3A57] bg-[#0B1724]/90 px-3 py-2 backdrop-blur-md sm:bottom-24">
      <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#8BA2B9]">waves now</p>
      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
        {WAVE_SCALE.map(([, c, l]) => <span key={l} className="flex items-center gap-1 font-mono text-[10px] text-[#C9DCEC]"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: c }} />{l}</span>)}
      </div>
    </div>
  );
}

type ColourBy = "temp" | "score" | "surf";
const SURF_COLOUR: Record<string, string> = { safe: "#22C55E", caution: "#F59E0B", unsafe: "#EF4444", flat: "#94A3B8" };
const SURF_SCALE: [string, string][] = [[SURF_COLOUR.safe, "safe to surf"], [SURF_COLOUR.caution, "surf with caution"], [SURF_COLOUR.unsafe, "not safe"], [SURF_COLOUR.flat, "too flat"]];

function TempLegend({ colourBy, setColourBy }: { colourBy: ColourBy; setColourBy: (v: ColourBy) => void }) {
  const scaleItems: [string, string][] = colourBy === "temp" ? TEMP_SCALE.map(([, c, l]) => [c, l]) : colourBy === "surf" ? SURF_SCALE : SCORE_SCALE;
  const [open, setOpen] = useState(false);
  return (
    <div data-testid="map-temp-legend" className="fixed bottom-24 left-4 z-[1000] max-w-[calc(100vw-5.5rem)] rounded-xl border border-[#1E3A57] bg-[#0B1724]/90 px-2 py-1.5 text-[10px] backdrop-blur-md sm:bottom-4 sm:px-3 sm:py-2 sm:text-xs">
      <div role="radiogroup" aria-label="Colour pins by" data-testid="map-colour-toggle" className="flex gap-1 font-mono text-[9px] uppercase tracking-[0.2em]">
        {([["temp", "sea temperature"], ["score", "swim score"], ["surf", "surf safety"]] as const).map(([v, label]) => (
          <button key={v} role="radio" aria-checked={colourBy === v} data-testid={`map-colour-${v}`} onClick={() => setColourBy(v)}
            className={`rounded-full px-2 py-1 transition-colors ${colourBy === v ? "bg-[#38BDF8] text-[#070F18]" : "text-[#8BA2B9] hover:text-[#F0F9FF]"}`}>{label}</button>
        ))}
        <button data-testid="map-legend-key" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="rounded-full px-2 py-1 text-[#7DD3FC] sm:hidden">{open ? "hide key" : "key"}</button>
      </div>
      <div className={`mt-1.5 flex-wrap gap-x-3 gap-y-1 ${open ? "flex" : "hidden sm:flex"}`}>
        {scaleItems.map(([c, label]) => (
          <span key={label} className="flex items-center gap-1 font-mono text-[10px] text-[#C9DCEC]"><span className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />{label}</span>
        ))}
        <span className="flex items-center gap-1 font-mono text-[10px] text-[#8BA2B9]"><span className="h-2.5 w-2.5 rounded-full bg-[#577390]" />no reading</span>
        {colourBy === "surf" && <span data-testid="map-surf-legend-note" className="w-full font-mono text-[9px] text-[#8BA2B9]">today's waves for average surfers, red within 3 km of a live sewage spill · wind, storms and beginner advice on each beach page</span>}
      </div>
    </div>
  );
}

function BeachLink({ lat, lon, onBeach }: { lat: number; lon: number; onBeach: (b: NearBeach | null) => void }) {
  const [beach, setBeach] = useState<NearBeach | null | undefined>(undefined);
  useEffect(() => {
    setBeach(undefined);
    api<{ beach: NearBeach | null }>(`/nearest-beach?lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}`).then((r) => { setBeach(r.beach); onBeach(r.beach); }).catch(() => setBeach(null));
  }, [lat, lon]); // eslint-disable-line react-hooks/exhaustive-deps
  if (beach === undefined) return <p data-testid="map-beach-loading" className="flex items-center gap-2 text-xs text-[#8BA2B9]"><Loader2 size={13} className="animate-spin" /> finding the nearest beach…</p>;
  if (!beach?.slug) return <p data-testid="map-beach-none" className="text-xs text-[#8BA2B9]">no named beach close to this photo</p>;
  return (
    <Link to={`/beach/${beach.slug}`} data-testid="map-beach-link"
      className="group flex items-center gap-3 rounded-xl border border-[#1E3A57] bg-[#070F18]/70 px-3 py-2.5 transition-colors hover:border-[#38BDF8]">
      <TreePalm size={16} className="shrink-0 text-[#38BDF8]" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold group-hover:text-[#7DD3FC]">{beach.name}</span>
        <span className="block truncate text-[11px] text-[#8BA2B9]">{beach.km.toFixed(1)} km away · tides, swim times and photos</span>
      </span>
      <ArrowRight size={15} className="shrink-0 text-[#7DD3FC] transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

const cleanTitle = (t: string) => tidyTitle(t.split(" -- ")[0].replace(/_/g, " "));

function PhotoPanel({ p, onClose, onFull }: { p: Placed; onClose: () => void; onFull: (centre: [number, number]) => void }) {
  const [beach, setBeach] = useState<NearBeach | null>(null);
  return (
    <aside data-testid="map-photo-panel" className="tide-rise absolute bottom-4 left-4 right-4 z-[1001] max-h-[70vh] overflow-y-auto rounded-2xl border border-[#1E3A57] bg-[#0B1724]/95 backdrop-blur-xl sm:bottom-auto sm:left-auto sm:right-6 sm:top-20 sm:w-[380px] sm:max-h-[calc(100vh-6rem)]">
      <div className="relative">
        <button data-testid="map-photo-open-btn" onClick={() => onFull(beach?.slug ? [beach.lat, beach.lon] : [p.lat, p.lon])} aria-label="Show photo full screen" className="block w-full cursor-zoom-in">
          <img src={p.url.replace("/1920px-", "/960px-")} alt={p.title} className="aspect-[16/10] w-full object-cover" data-testid="map-photo-image" />
        </button>
        <button data-testid="map-photo-close-btn" onClick={onClose} aria-label="Close" className="absolute right-3 top-3 rounded-full bg-[#070F18]/70 p-1.5 backdrop-blur-md hover:bg-[#070F18]"><X size={16} /></button>
      </div>
      <div className="space-y-3 p-4">
        <h2 className="font-display text-lg font-semibold leading-snug" data-testid="map-photo-title">{cleanTitle(p.title)}</h2>
        <p className="flex items-center gap-1.5 font-mono text-xs text-[#8BA2B9]"><MapPin size={13} className="text-[#FF6B6B]" />{formatCoords(p.lat, p.lon)}</p>
        <BeachLink lat={p.lat} lon={p.lon} onBeach={setBeach} />
        {p.description && <p className="text-sm leading-relaxed text-[#C9DCEC]">{p.description}</p>}
        <a href={p.page} target="_blank" rel="noreferrer" className="block font-mono text-[10px] text-[#577390] hover:text-[#8BA2B9]">
          Photo: {p.artist} · {p.license} · Wikimedia Commons
        </a>
      </div>
    </aside>
  );
}

const camIcon = (i: number) => L.divIcon({
  className: "", iconSize: [26, 26], iconAnchor: [13, 13],
  html: `<span data-testid="map-cam-${i}" class="tide-cam"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m16 13 5.2 3.5a.5.5 0 0 0 .8-.4V7.9a.5.5 0 0 0-.8-.4L16 11"/><rect x="2" y="6" width="14" height="12" rx="2"/></svg></span>`,
});

const pinIcon = (b: BeachPin, c: string, sewage = false) => L.divIcon({
  className: "",
  iconSize: [22, 22],
  iconAnchor: [11, 22],
  popupAnchor: [0, -20],
  html: `<span data-testid="map-beach-pin-${b.slug}" class="tide-pin" style="background:${c};box-shadow:0 0 10px ${c}99">${b.n > 1 ? `<b>${b.n > 99 ? "99+" : b.n}</b>` : ""}</span>${sewage ? `<span data-testid="map-sewage-${b.slug}" title="sewage spilling nearby right now" style="position:absolute;top:-7px;right:-9px;display:flex;height:15px;width:15px;align-items:center;justify-content:center;border-radius:9999px;background:#DC2626;border:2px solid #070F18;color:#fff;font:800 9px/1 monospace;box-shadow:0 0 8px rgba(220,38,38,.8)">!</span>` : ""}`,
});

function Viewport({ onView }: { onView: (m: L.Map) => void }) {
  const map = useMapEvents({ moveend: () => onView(map), zoomend: () => onView(map) });
  useEffect(() => { onView(map); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function MapHandle({ set }: { set: (m: L.Map) => void }) {
  const map = useMap();
  useEffect(() => set(map), [map, set]);
  return null;
}

function PinTip({ b, t, sc, surf }: { b: BeachPin; t?: number; sc?: number; surf?: string }) {
  return (
    <div data-testid="map-pin-tip">
      <p className="font-display text-sm font-semibold text-[#F0F9FF]">{b.name}</p>
      <p className="font-mono text-[10px] text-[#C9DCEC]">{t !== undefined ? `sea ${Math.round(t)}°C` : "no sea reading yet"}{sc !== undefined ? ` · score ${sc}` : ""}{b.n > 1 ? ` · +${b.n - 1} nearby, zoom in` : ""}</p>
      {surf && <p data-testid="map-pin-tip-surf" className="font-mono text-[10px] font-semibold" style={{ color: SURF_COLOUR[surf] }}>{SURF_SCALE.find(([c]) => c === SURF_COLOUR[surf])?.[1]} · average surfers</p>}
      <p className="font-mono text-[10px] text-[#7DD3FC]">tap for tides &amp; photos</p>
    </div>
  );
}

const PIN_KINDS = ["beaches", "photos", "dogs", "accessible", "lifeguards"] as const;
type PinKind = (typeof PIN_KINDS)[number];

export default function ExploreMap() {
  usePageMeta("Coastal photo map · Tide", "Explore thousands of beaches and coastal photos on a map you can pan and zoom, each with its own tide times and swim conditions.", "/map");
  const sewage = useSewage();
  const [list, setList] = useState<Bg[]>([]);
  const [active, setActive] = useState<Placed | null>(null);
  const [pins, setPins] = useState<Record<PinKind, boolean>>({ beaches: true, photos: false, dogs: false, accessible: false, lifeguards: false });
  const [touring, setTouring] = useState(false);
  const [me, setMe] = useState<[number, number] | null>(null);
  const [full, setFull] = useState<{ list: Placed[]; start: number } | null>(null);
  const [map, setMap] = useState<L.Map | null>(null);
  const [locating, setLocating] = useState(false);

  const [beaches, setBeaches] = useState<BeachPin[]>([]);
  const [inView, setInView] = useState(0);
  const [temps, setTemps] = useState<{ grid: number; temps: Record<string, number> }>({ grid: 0.5, temps: {} });
  const [scores, setScores] = useState<{ grid: number; scores: Record<string, SwimScore> }>({ grid: 0.5, scores: {} });
  const [colourBy, setColourBy] = useState<ColourBy>("temp");
  const [surfMap, setSurfMap] = useState<{ grid: number; cells: Record<string, string>; spilling: [number, number][]; km: number } | null>(null);
  useEffect(() => { if (colourBy === "surf" && !surfMap) api<NonNullable<typeof surfMap>>("/surf-map").then(setSurfMap).catch(() => {}); }, [colourBy, surfMap]);
  const surfLevel = (b: { lat: number; lon: number }) => {
    if (!surfMap) return undefined;
    const lvl = surfMap.cells[gridKey(b.lat, b.lon, surfMap.grid)];
    if (!lvl) return undefined;
    const k = Math.cos((b.lat * Math.PI) / 180);
    const near = surfMap.spilling.some(([la, lo]) => Math.hypot(la - b.lat, (lo - b.lon) * k) * 111 <= surfMap.km);
    return near ? "unsafe" : lvl;
  };
  const [wavesOn, setWavesOn] = useState(false);
  const [warmOn, setWarmOn] = useState(false);
  const [zoom, setZoom] = useState(4);
  const [waves, setWaves] = useState<[number, number, number][] | null>(null);
  const [hit] = useState<MapHit | null>(null);
  const [camsOn, setCamsOn] = useState(false);
  const [camCat, setCamCat] = useState("");
  const [params, setParams] = useSearchParams();
  const secret = params.get("nude") === "1";
  useEffect(() => { if (secret) setNudeMode(true); }, [secret]);
  const naturist = secret;
  const [nude, setNude] = useState<NudeSpot | null>(null);
  useEffect(() => { if (!secret) setNude(null); }, [secret]);
  const [nudeCount, setNudeCount] = useState<number | null>(null);
  const [cams, setCams] = useState<Cam[]>([]);
  const [cam, setCam] = useState<Cam | null>(null);
  const [eventsOn, setEventsOn] = useState(false);
  const [rainOn, setRainOn] = useState(false);
  const radar = useRadar(rainOn);
  const [sharksOn, setSharksOn] = useState(false);
  const [foodOn, setFoodOn] = useState(false);
  const [wrecksOn, setWrecksOn] = useState(false);
  const [swellsOn, setSwellsOn] = useState(false);
  const [sewageOn, setSewageOn] = useState(false);
  const [spillsOn, setSpillsOn] = useState(false);
  const [schoolsOn, setSchoolsOn] = useState(false);
  const [schoolCount, setSchoolCount] = useState<number | null>(null);
  const [wsOn, setWsOn] = useState(false);
  const [wsCount, setWsCount] = useState<number | null>(null);
  const [sewageCount, setSewageCount] = useState<number | null>(null);
  const [swellCount, setSwellCount] = useState<number | null>(null);
  const [wildOn, setWildOn] = useState(false);
  const [wildHint, setWildHint] = useState<"zoom" | "none" | "error" | null>(null);
  const [wreckHint, setWreckHint] = useState<"zoom" | "none" | "error" | null>(null);
  const [foodHint, setFoodHint] = useState<"zoom" | "none" | null>(null);
  const [accCount, setAccCount] = useState<Partial<Record<AccessKind, { shown: number; checked: number }>>>({});
  const [shark, setShark] = useState<SharkSpot | null>(null);
  const allSharks = useSharks(sharksOn);
  const [sharkWeek, setSharkWeek] = useState(true);
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  const sharks = allSharks && (sharkWeek ? allSharks.filter((x) => x.date >= weekAgo) : allSharks);
  const [spot, setSpot] = useState<EventSpot | null>(null);
  const [evSearch, setEvSearch] = useState<string | null>(null);
  const [own, setOwn] = useState<Record<string, { temp?: number | null; wave?: number | null }>>({});
  const camReq = useRef(0);
  const loadCams = (m: L.Map) => {
    const b = m.getBounds(), id = ++camReq.current, clamp = (v: number, a: number) => Math.max(-a, Math.min(a, v));
    api<{ items: Cam[] }>(`/webcams-map?s=${clamp(b.getSouth(), 90).toFixed(3)}&n=${clamp(b.getNorth(), 90).toFixed(3)}&w=${clamp(b.getWest(), 180).toFixed(3)}&e=${clamp(b.getEast(), 180).toFixed(3)}&z=${m.getZoom()}${camCat ? `&category=${camCat}` : ""}`)
      .then((r) => id === camReq.current && setCams(r.items)).catch(() => {});
  };
  useEffect(() => { if (camsOn && map) loadCams(map); else setCams([]); }, [camsOn, map, camCat]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setInterval(() => setOwn({}), 30 * 60 * 1000); return () => clearInterval(t); }, []);
  useEffect(() => {
    const want = beaches.filter((b) => b.n === 1 && !own[b.slug]).map((b) => b.slug);
    if (beaches.length > 80 || !want.length) return;
    api<{ items: Record<string, { temp?: number | null; wave?: number | null }> }>("/beach-readings", { method: "POST", json: { slugs: want.slice(0, 80) } })
      .then((r) => setOwn((o) => ({ ...o, ...r.items }))).catch(() => {});
  }, [beaches]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!wavesOn) return;
    const load = () => api<{ waves: Record<string, [number, number, number]> }>("/wave-grid").then((r) => setWaves(Object.values(r.waves))).catch(() => setWaves((w) => w ?? []));
    load();
    const t = setInterval(load, 15 * 60 * 1000);
    return () => clearInterval(t);
  }, [wavesOn]);
  const openPhoto = (p: Placed) => {
    setActive(p);
    api<{ beach: NearBeach | null }>(`/nearest-beach?lat=${p.lat.toFixed(2)}&lon=${p.lon.toFixed(2)}`)
      .then((r) => { if (r.beach?.slug) navigate(`/beach/${r.beach.slug}`); }).catch(() => {});
  };
  const req = useRef(0);
  const navigate = useNavigate();
  const routeId = params.get("route");
  const walk = useWalkRoute(routeId, Number(params.get("lat")) || 0, Number(params.get("lon")) || 0);
  const closeWalk = () => { const p = new URLSearchParams(params); p.delete("route"); setParams(p, { replace: true }); };
  const start = useRef<{ c: [number, number]; z: number }>({
    c: [Number(params.get("lat")) || 48, Number(params.get("lon")) || 4], z: Math.min(17, Math.max(2, Number(params.get("z")) || 4)),
  });
  useEffect(() => {
    loadBackgrounds().then(setList);
    api<{ grid: number; temps: Record<string, number> }>("/beach-temps").then(setTemps).catch(() => {});
    api<{ grid: number; scores: Record<string, SwimScore> }>("/swim-scores").then(setScores).catch(() => {});
  }, []);
  const onView = (m: L.Map) => {
    const b = m.getBounds(), id = ++req.current, c = m.getCenter();
    setZoom(m.getZoom());
    if (camsOn) loadCams(m);
    setParams((p) => ({ lat: c.lat.toFixed(4), lon: c.lng.toFixed(4), z: String(m.getZoom()), ...(p.get("route") ? { route: p.get("route")! } : {}), ...(p.get("nude") === "1" ? { nude: "1" } : {}) }), { replace: true });
    const q = `grid=${pinGrid(m.getZoom())}&s=${Math.max(-90, b.getSouth()).toFixed(3)}&n=${Math.min(90, b.getNorth()).toFixed(3)}&w=${Math.max(-540, b.getWest()).toFixed(3)}&e=${Math.min(540, b.getEast()).toFixed(3)}`;
    api<{ items: BeachPin[]; total: number }>(`/beach-pins?${q}`).then((r) => { if (id === req.current) { setBeaches(r.items); setInView(r.total); } }).catch(() => {});
  };
  const placed = useMemo(
    () => list.flatMap((b, i) => (typeof b.lat === "number" && typeof b.lon === "number" ? [{ ...b, lat: b.lat, lon: b.lon, i }] : [])),
    [list],
  );
  useEffect(() => {
    if (!touring || !placed.length || !map) return;
    const hop = () => {
      const p = placed[Math.floor(Math.random() * placed.length)];
      setActive(p);
      map.flyTo([p.lat, p.lon], Math.max(map.getZoom(), 9), { duration: 1.2 });
    };
    hop();
    const t = setInterval(hop, 9000);
    return () => clearInterval(t);
  }, [touring, placed, map]);
  const locate = () => {
    if (me) { setMe(null); return; }
    if (!navigator.geolocation || !map) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition((pos) => {
      setLocating(false); setMe([pos.coords.latitude, pos.coords.longitude]);
      map.flyTo([pos.coords.latitude, pos.coords.longitude], 10, { duration: 1.2 });
    }, () => setLocating(false), { timeout: 10000 });
  };
  const togglePin = (k: PinKind) => {
    setActive(null);
    setPins((p) => {
      const access = k === "dogs" || k === "accessible" || k === "lifeguards";
      if (!p[k] && access) return { ...p, beaches: false, photos: false, [k]: true };
      const next = { ...p, [k]: !p[k] };
      return access && !Object.values(next).some(Boolean) ? { ...next, beaches: true } : next;
    });
    if (k === "photos" && pins.photos) setTouring(false);
  };
  const btn = "flex h-10 w-10 items-center justify-center rounded-full border border-[#1E3A57] bg-[#0B1724]/90 backdrop-blur-md hover:border-[#38BDF8] disabled:opacity-40";
  const shown = beaches.length;

  return (
    <div className="fixed inset-0 bg-[#050B13] text-[#F0F9FF]" data-testid="explore-map-page">
      <header className="pointer-events-none absolute left-0 right-0 top-0 z-[1000] flex flex-wrap items-center justify-between gap-x-3 gap-y-2 bg-gradient-to-b from-[#050B13] to-transparent px-4 py-3">
        <div className="pointer-events-auto flex min-w-0 items-center gap-3">
          {!secret && <Link to="/" data-testid="map-back-btn" aria-label="Back to Tide" className="rounded-full border border-[#1E3A57] bg-[#0B1724]/90 p-2 hover:border-[#38BDF8]"><ArrowLeft size={18} /></Link>}
          <div className="min-w-0">
            <h1 className="font-display text-lg font-semibold">{secret ? "Naturist beaches" : "World map"}</h1>
            {!secret && <p className="truncate font-mono text-[10px] text-[#8BA2B9]" data-testid="map-count">{inView.toLocaleString()} beaches in view{shown < inView ? " · zoom in for every pin" : ""}<span className="hidden sm:inline"> · drag, scroll or pinch to explore</span></p>}
          </div>
        </div>
        {!secret && <div data-testid="map-toolbar" className="pointer-events-auto -mx-4 flex max-w-[100vw] flex-col gap-2 sm:mx-0 sm:max-w-none sm:flex-row sm:flex-wrap sm:items-center">
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto px-4 [&>*]:shrink-0 sm:contents">
          <div role="group" aria-label="Pins on map" data-testid="map-filter" className="flex shrink-0 rounded-full border border-[#1E3A57] bg-[#0B1724] p-0.5 font-mono text-[11px]">
            {PIN_KINDS.map((v) => (
              <button key={v} aria-pressed={pins[v]} data-testid={`map-filter-${v}`} onClick={() => togglePin(v)}
                className={`rounded-full px-3 py-1.5 transition-colors ${pins[v] ? "bg-[#38BDF8] text-[#070F18]" : "text-[#8BA2B9] hover:text-[#F0F9FF]"}`}>{v === "dogs" ? "dog friendly" : v}</button>
            ))}
          </div>
          </div>
          <div data-testid="map-layer-row" className="no-scrollbar flex items-center gap-2 overflow-x-auto px-4 [&>*]:shrink-0 sm:contents">
          <button data-testid="map-warm-toggle" onClick={() => setWarmOn((v) => !v)} aria-pressed={warmOn} aria-label="Colour the sea by temperature"
            className={`flex h-10 items-center gap-1.5 rounded-full border px-3 font-mono text-[11px] backdrop-blur-md transition-colors ${warmOn ? "border-[#FB923C] bg-[#FB923C] text-[#070F18]" : "border-[#1E3A57] bg-[#0B1724]/90 text-[#C9DCEC] hover:border-[#FB923C]"}`}>
            <Thermometer size={15} /> sea temp
          </button>
          <button data-testid="map-wave-toggle" onClick={() => setWavesOn((v) => !v)} aria-pressed={wavesOn} aria-label="Shade the sea by wave height"
            className={`flex h-10 items-center gap-1.5 rounded-full border px-3 font-mono text-[11px] backdrop-blur-md transition-colors ${wavesOn ? "border-[#38BDF8] bg-[#38BDF8] text-[#070F18]" : "border-[#1E3A57] bg-[#0B1724]/90 text-[#C9DCEC] hover:border-[#38BDF8]"}`}>
            <Waves size={15} /> waves
          </button>
          <button data-testid="map-cams-toggle" onClick={() => setCamsOn((v) => !v)} aria-pressed={camsOn} aria-label="Show beach webcams"
            className={`flex h-10 items-center gap-1.5 rounded-full border px-3 font-mono text-[11px] backdrop-blur-md transition-colors ${camsOn ? "border-[#FBBF24] bg-[#FBBF24] text-[#070F18]" : "border-[#1E3A57] bg-[#0B1724]/90 text-[#C9DCEC] hover:border-[#FBBF24]"}`}>
            <Video size={15} /> cams
          </button>
          {camsOn && <select data-testid="map-cams-category" value={camCat} onChange={(e) => setCamCat(e.target.value)} aria-label="Webcam category"
            className="h-10 rounded-full border border-[#FBBF24]/60 bg-[#0B1724]/90 px-3 font-mono text-[11px] text-[#FCD34D] outline-none backdrop-blur-md">
            <option value="">all cams</option>
            {CAM_CATEGORIES.map(([id, l]) => <option key={id} value={id}>{l}</option>)}
          </select>}
          <button data-testid="map-rain-toggle" onClick={() => setRainOn((v) => !v)} aria-pressed={rainOn} aria-label="Show live rain radar"
            className={`flex h-10 items-center gap-1.5 rounded-full border px-3 font-mono text-[11px] backdrop-blur-md transition-colors ${rainOn ? "border-[#60A5FA] bg-[#60A5FA] text-[#070F18]" : "border-[#1E3A57] bg-[#0B1724]/90 text-[#C9DCEC] hover:border-[#60A5FA]"}`}>
            <CloudRain size={15} /> rain
          </button>
          <button data-testid="map-sharks-toggle" onClick={() => { setSharksOn((v) => !v); setShark(null); }} aria-pressed={sharksOn} aria-label="Show recent shark attacks"
            className={`flex h-10 items-center gap-1.5 rounded-full border px-3 font-mono text-[11px] backdrop-blur-md transition-colors ${sharksOn ? "border-[#FCA5A5] bg-[#FCA5A5] text-[#070F18]" : "border-[#1E3A57] bg-[#0B1724]/90 text-[#C9DCEC] hover:border-[#FCA5A5]"}`}>
            <Info size={15} /> shark attacks
          </button>
          <button data-testid="map-events-toggle" onClick={() => { setEventsOn((v) => !v); setSpot(null); setEvSearch(null); }} aria-pressed={eventsOn} aria-label="Show upcoming local events"
            className={`flex h-10 items-center gap-1.5 rounded-full border px-3 font-mono text-[11px] backdrop-blur-md transition-colors ${eventsOn ? "border-[#F472B6] bg-[#F472B6] text-[#070F18]" : "border-[#1E3A57] bg-[#0B1724]/90 text-[#C9DCEC] hover:border-[#F472B6]"}`}>
            <CalendarDays size={15} /> events
          </button>
          <button data-testid="map-wildlife-toggle" onClick={() => setWildOn((v) => !v)} aria-pressed={wildOn} aria-label="Show seals, dolphins and puffins"
            className={`flex h-10 items-center gap-1.5 rounded-full border px-3 font-mono text-[11px] backdrop-blur-md transition-colors ${wildOn ? "border-[#67E8F9] bg-[#67E8F9] text-[#070F18]" : "border-[#1E3A57] bg-[#0B1724]/90 text-[#C9DCEC] hover:border-[#67E8F9]"}`}>
            <Fish size={15} /> wildlife
          </button>
          <button data-testid="map-sewage-toggle" onClick={() => setSewageOn((v) => !v)} aria-pressed={sewageOn} aria-label="Show sewage reports from the last 7 days"
            className={`flex h-10 items-center gap-1.5 rounded-full border px-3 font-mono text-[11px] backdrop-blur-md transition-colors ${sewageOn ? "border-[#EF4444] bg-[#EF4444] text-white" : "border-[#1E3A57] bg-[#0B1724]/90 text-[#C9DCEC] hover:border-[#EF4444]"}`}>
            <span className="h-2 w-2 rounded-full bg-[#EF4444] ring-1 ring-white" /> sewage reports
          </button>
          <button data-testid="map-spill-league-toggle" onClick={() => setSpillsOn((v) => !v)} aria-pressed={spillsOn} aria-label="Show the worst spill league beaches"
            className={`flex h-10 items-center gap-1.5 rounded-full border px-3 font-mono text-[11px] backdrop-blur-md transition-colors ${spillsOn ? "border-[#B91C1C] bg-[#B91C1C] text-white" : "border-[#1E3A57] bg-[#0B1724]/90 text-[#C9DCEC] hover:border-[#B91C1C]"}`}>
            <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#B91C1C] font-mono text-[8px] font-bold text-white ring-1 ring-white">1</span> worst spills
          </button>
          <button data-testid="map-surf-safety-toggle" onClick={() => { setColourBy((v) => (v === "surf" ? "temp" : "surf")); setPins((p) => ({ ...p, beaches: true })); }} aria-pressed={colourBy === "surf"} aria-label="Colour beaches by surf safety today"
            className={`flex h-10 items-center gap-1.5 rounded-full border px-3 font-mono text-[11px] backdrop-blur-md transition-colors ${colourBy === "surf" ? "border-[#22C55E] bg-[#22C55E] text-[#070F18]" : "border-[#1E3A57] bg-[#0B1724]/90 text-[#C9DCEC] hover:border-[#22C55E]"}`}>
            <span className="flex gap-0.5"><span className="h-2 w-2 rounded-full bg-[#22C55E]" /><span className="h-2 w-2 rounded-full bg-[#F59E0B]" /><span className="h-2 w-2 rounded-full bg-[#EF4444]" /></span> safe to surf
          </button>
          <button data-testid="map-surf-schools-toggle" onClick={() => setSchoolsOn((v) => !v)} aria-pressed={schoolsOn} aria-label="Show surf schools listed on Tide"
            className={`flex h-10 items-center gap-1.5 rounded-full border px-3 font-mono text-[11px] backdrop-blur-md transition-colors ${schoolsOn ? "border-[#4ADE80] bg-[#4ADE80] text-[#070F18]" : "border-[#1E3A57] bg-[#0B1724]/90 text-[#C9DCEC] hover:border-[#4ADE80]"}`}>
            <Waves size={13} /> surf schools
          </button>
          <button data-testid="map-watersports-toggle" onClick={() => setWsOn((v) => !v)} aria-pressed={wsOn} aria-label="Show watersports clubs and hire places"
            className={`flex h-10 items-center gap-1.5 rounded-full border px-3 font-mono text-[11px] backdrop-blur-md transition-colors ${wsOn ? "border-[#22D3EE] bg-[#22D3EE] text-[#070F18]" : "border-[#1E3A57] bg-[#0B1724]/90 text-[#C9DCEC] hover:border-[#22D3EE]"}`}>
            <Anchor size={13} /> watersports
          </button>
          <button data-testid="map-swells-toggle" onClick={() => setSwellsOn((v) => !v)} aria-pressed={swellsOn} aria-label="Show this week's biggest swells"
            className={`flex h-10 items-center gap-1.5 rounded-full border px-3 font-mono text-[11px] backdrop-blur-md transition-colors ${swellsOn ? "border-[#F97316] bg-[#F97316] text-[#070F18]" : "border-[#1E3A57] bg-[#0B1724]/90 text-[#C9DCEC] hover:border-[#F97316]"}`}>
            <Waves size={13} /> big swells
          </button>
          <button data-testid="map-wrecks-toggle" onClick={() => setWrecksOn((v) => !v)} aria-pressed={wrecksOn} aria-label="Show shipwrecks"
            className={`flex h-10 items-center gap-1.5 rounded-full border px-3 font-mono text-[11px] backdrop-blur-md transition-colors ${wrecksOn ? "border-[#FDBA74] bg-[#FDBA74] text-[#070F18]" : "border-[#1E3A57] bg-[#0B1724]/90 text-[#C9DCEC] hover:border-[#FDBA74]"}`}>
            <Anchor size={15} /> wrecks
          </button>
          <button data-testid="map-food-toggle" onClick={() => setFoodOn((v) => !v)} aria-pressed={foodOn} aria-label="Show cafés, pubs and restaurants near beaches"
            className={`flex h-10 items-center gap-1.5 rounded-full border px-3 font-mono text-[11px] backdrop-blur-md transition-colors ${foodOn ? "border-[#FDBA74] bg-[#FDBA74] text-[#070F18]" : "border-[#1E3A57] bg-[#0B1724]/90 text-[#C9DCEC] hover:border-[#FDBA74]"}`}>
            <Coffee size={15} /> food
          </button>
          <button data-testid="map-locate-btn" onClick={locate} aria-pressed={!!me} aria-label={me ? "Hide my location" : "Show my location"} title={me ? "hide my location" : "show my location"}
            className={`${btn} ${me ? "!border-[#38BDF8] !bg-[#38BDF8] text-[#070F18]" : ""}`}>{locating ? <Loader2 size={16} className="animate-spin" /> : <Crosshair size={16} />}</button>
          <button data-testid="map-random-btn" onClick={() => { if (!touring) setPins((p) => ({ ...p, photos: true })); setTouring((v) => !v); }} aria-pressed={touring} aria-label={touring ? "Stop the photo tour" : "Tour random photos"} title={touring ? "stop the photo tour" : "tour random photos"}
            className={`${btn} ${touring ? "!border-[#38BDF8] !bg-[#38BDF8] text-[#070F18]" : ""}`}><Shuffle size={16} /></button>
          </div>
        </div>}
      </header>
      <MapContainer center={start.current.c} zoom={start.current.z} minZoom={2} maxZoom={17} worldCopyJump zoomControl={false} className="tide-map absolute inset-0" data-testid="map-canvas">
        <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' />
        <Viewport onView={onView} />
        {!secret && pins.dogs && <AccessLayer kind="dogs" onCount={(n) => setAccCount((c) => ({ ...c, dogs: n }))} />}
        {!secret && pins.accessible && <AccessLayer kind="accessible" onCount={(n) => setAccCount((c) => ({ ...c, accessible: n }))} />}
        {naturist && <NaturistLayer onCount={setNudeCount} onPick={setNude} />}
        {!secret && pins.lifeguards && <AccessLayer kind="lifeguards" onCount={(n) => setAccCount((c) => ({ ...c, lifeguards: n }))} />}
        {!secret && walk && <RouteLines route={walk} />}
        {!secret && me && <CircleMarker center={me} radius={7} pathOptions={{ color: "#FFFFFF", weight: 2, fillColor: "#38BDF8", fillOpacity: 1 }}><Tooltip direction="top" offset={[0, -8]} className="tide-tip">you are here</Tooltip></CircleMarker>}
        {!secret && rainOn && radar.frames && <RainLayer frames={radar.frames} i={radar.i} />}
        {!secret && sharksOn && sharks && <SharkLayer spots={sharks} onPick={(x) => x.beaches[0]?.slug ? navigate(`/beach/${x.beaches[0].slug}`) : api<{ beach: NearBeach | null }>(`/nearest-beach?lat=${x.lat.toFixed(2)}&lon=${x.lon.toFixed(2)}`).then((r) => r.beach?.slug ? navigate(`/beach/${r.beach.slug}`) : setShark(x)).catch(() => setShark(x))} />}
        {!secret && warmOn && Object.entries(temps.temps).map(([k, t]) => {
          const [la, lo] = k.split(",").map(Number);
          return <Rectangle key={`t${k}`} bounds={[[la, lo], [la + temps.grid, lo + temps.grid]]} interactive={false}
            pathOptions={{ renderer: CANVAS, stroke: false, fillColor: tempColour(t), fillOpacity: 0.5 }} />;
        })}
        {!secret && wavesOn && waves?.map(([la, lo, h]) => (
          <CircleMarker key={`w${la},${lo}`} center={[la, lo]} radius={zoom <= 4 ? 7 : zoom <= 6 ? 13 : zoom <= 8 ? 22 : 32} interactive={false}
            pathOptions={{ stroke: false, fillColor: waveColour(h), fillOpacity: zoom <= 6 ? 0.55 : 0.3 }} />
        ))}
        {!secret && hit?.kind === "place" && <CircleMarker center={[hit.lat, hit.lon]} radius={8} pathOptions={{ color: "#FFFFFF", weight: 2, fillColor: "#FF6B6B", fillOpacity: 0.9 }}
          eventHandlers={{ click: () => api<{ beach: NearBeach | null }>(`/nearest-beach?lat=${hit.lat.toFixed(2)}&lon=${hit.lon.toFixed(2)}`).then((r) => r.beach?.slug && navigate(`/beach/${r.beach.slug}`)).catch(() => {}) }}><Tooltip permanent direction="top" offset={[0, -8]} className="tide-tip">{hit.name}</Tooltip></CircleMarker>}
        <MapHandle set={setMap} />
        {!secret && camsOn && cams.map((c, i) => c.lat != null && c.lon != null && c.live && (
          <Marker key={`cam${c.id}`} position={[c.lat, c.lon]} icon={camIcon(i)} zIndexOffset={500} eventHandlers={{ click: () => setCam(c) }}>
            <Tooltip direction="top" offset={[0, -12]} className="tide-tip"><span className="font-mono text-[11px]"><b className="text-[#FCD34D]">{c.live ? "live cam" : "cam"}</b> · {c.title}</span></Tooltip>
          </Marker>
        ))}
        {!secret && foodOn && <FoodLayer onZoomHint={setFoodHint} />}
        {!secret && wrecksOn && <WreckLayer onHint={setWreckHint} />}
        {!secret && swellsOn && <SwellLayer onCount={setSwellCount} />}
        {!secret && sewageOn && <SewageLayer onCount={setSewageCount} />}
        {!secret && spillsOn && <SpillLeagueLayer />}
        {!secret && schoolsOn && <SurfSchoolLayer onCount={setSchoolCount} />}
        {!secret && wsOn && <WatersportsLayer onCount={setWsCount} />}
        {!secret && wildOn && <WildlifeLayer onHint={setWildHint} />}
        {!secret && eventsOn && <EventsLayer onPick={(x) => navigate(`/beach/${x.slug}`)} onSearching={setEvSearch} />}
        {!secret && pins.photos && placed.map((p) => (
          <CircleMarker key={`p${p.i}`} center={[p.lat, p.lon]} radius={active?.i === p.i ? 7 : 4}
            pathOptions={{ color: active?.i === p.i ? "#FFFFFF" : "#070F18", weight: 1, fillColor: active?.i === p.i ? "#FF6B6B" : "#38BDF8", fillOpacity: 1 }}
            eventHandlers={{ click: () => openPhoto(p) }} />
        ))}
        {!secret && pins.beaches && beaches.map((b) => {
          const t = own[b.slug]?.temp ?? temps.temps[gridKey(b.lat, b.lon, temps.grid)];
          const sc = scores.scores[gridKey(b.lat, b.lon, scores.grid)]?.score;
          const sl = colourBy === "surf" ? surfLevel(b) : undefined;
          const c = colourBy === "temp" ? tempColour(t) : colourBy === "surf" ? (sl ? SURF_COLOUR[sl] : "#577390") : sc === undefined ? "#577390" : scoreColour(sc);
          return (
            <Marker key={b.slug} position={[b.lat, b.lon]} icon={pinIcon(b, c, !!sewage?.has(b.slug))} eventHandlers={{ click: () => navigate(`/beach/${b.slug}`), contextmenu: (e) => e.target.openPopup() }}>
              <Tooltip direction="top" offset={[0, -20]} className="tide-tip"><PinTip b={b} t={t} sc={sc} surf={sl} /><span className="block font-mono text-[9px] text-[#8BA2B9]">right-click or long-press for directions</span></Tooltip>
              <Popup className="tide-pop" closeButton={false} offset={[0, -16]}>
                <span className="flex flex-col gap-1.5 p-1">
                  <a href={`/beach/${b.slug}`} onClick={(e) => { e.preventDefault(); navigate(`/beach/${b.slug}`); }} className="text-sm font-bold text-[#070F18] hover:underline">{b.name}</a>
                  <a href={directionsUrl(b.lat, b.lon, b.name)} target="_blank" rel="noreferrer" data-testid={`map-pin-directions-${b.slug}`} className="font-mono text-[11px] text-[#0369A1] underline">directions</a>
                  <a href={`/beach/${b.slug}`} onClick={(e) => { e.preventDefault(); navigate(`/beach/${b.slug}`); }} className="font-mono text-[11px] text-[#0369A1] underline">open beach page</a>
                </span>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
      {!secret && routeId && <RouteChip route={walk} onClose={closeWalk} />}
      {!secret && <div className="absolute bottom-48 right-4 z-[1000] flex flex-col gap-2 sm:bottom-6">
        <button data-testid="map-zoom-in-btn" onClick={() => map?.zoomIn()} aria-label="Zoom in" className={btn}>+</button>
        <button data-testid="map-zoom-out-btn" onClick={() => map?.zoomOut()} aria-label="Zoom out" className={btn}>−</button>
      </div>}
      {!secret && pins.beaches && <TempLegend colourBy={colourBy} setColourBy={setColourBy} />}
      {!secret && wavesOn && <WaveLegend />}
      {!secret && warmOn && <WarmLegend />}
      {!secret && (pins.dogs || pins.accessible) && (accCount.dogs || accCount.accessible) && <p data-testid="map-access-hint" className="absolute bottom-20 left-1/2 z-[1000] -translate-x-1/2 whitespace-nowrap rounded-full bg-[#0B1724]/90 px-3 py-1.5 font-mono text-[10px] text-[#C9DCEC]">
        {[pins.dogs && accCount.dogs && `${accCount.dogs.shown} dog friendly`, pins.accessible && accCount.accessible && `${accCount.accessible.shown} accessible`].filter(Boolean).join(" · ")} beaches in view · {Math.max(accCount.dogs?.checked ?? 0, accCount.accessible?.checked ?? 0).toLocaleString()} beaches checked so far, more added every hour</p>}
      {naturist && <p data-testid="map-naturist-hint" className="absolute bottom-36 left-1/2 z-[1000] -translate-x-1/2 whitespace-nowrap rounded-full border border-[#FDBA74]/50 bg-[#0B1724]/95 px-3 py-1.5 font-mono text-[10px] text-[#FDBA74]">
        {secret ? "secret mode · " : ""}{nudeCount == null ? "finding naturist beaches…" : `${nudeCount.toLocaleString()} naturist beaches around the world`}</p>}
      {!secret && pins.lifeguards && accCount.lifeguards && <p data-testid="map-lifeguard-hint" className="absolute bottom-28 left-1/2 z-[1000] -translate-x-1/2 whitespace-nowrap rounded-full bg-[#0B1724]/90 px-3 py-1.5 font-mono text-[10px] text-[#FECACA]">
        {accCount.lifeguards.checked < 0 ? "zoom in to see beaches with lifeguards" : `${accCount.lifeguards.shown} beaches with a mapped lifeguard post in view · most are only staffed in summer`}</p>}
      {!secret && rainOn && <RainChip frames={radar.frames} i={radar.i} />}
      {!secret && sharksOn && shark && <SharkPanel s={shark} onClose={() => setShark(null)} />}
      {!secret && sharksOn && allSharks && !!allSharks.length && (
        <div data-testid="map-sharks-range" className="absolute bottom-28 left-1/2 z-[1000] flex -translate-x-1/2 rounded-full border border-[#1E3A57] bg-[#0B1724]/90 p-0.5 font-mono text-[10px] backdrop-blur-md">
          {([[true, "this week"], [false, "last 30 days"]] as const).map(([w, label]) => (
            <button key={label} data-testid={`map-sharks-${w ? "week" : "month"}`} onClick={() => { setSharkWeek(w); setShark(null); }} aria-pressed={sharkWeek === w}
              className={`rounded-full px-2.5 py-1 transition-colors ${sharkWeek === w ? "bg-[#FCA5A5] text-[#070F18]" : "text-[#C9DCEC] hover:text-white"}`}>
              {label} · {w ? allSharks.filter((x) => x.date >= weekAgo).length : allSharks.length}
            </button>
          ))}
        </div>
      )}
      {!secret && sharksOn && sharks && !sharks.length && <p data-testid="map-sharks-none" className="absolute bottom-20 left-1/2 z-[1000] -translate-x-1/2 rounded-full bg-[#0B1724]/90 px-3 py-1.5 font-mono text-[10px] text-[#C9DCEC]">{allSharks?.length ? "no shark reports this week" : "no shark reports in the last 30 days, or still checking the news"}</p>}
      {!secret && wildOn && (
        <div data-testid="map-wildlife-legend" className="absolute bottom-40 left-1/2 z-[1000] flex -translate-x-1/2 items-center gap-3 whitespace-nowrap rounded-full bg-[#0B1724]/90 px-3 py-1.5 font-mono text-[10px] text-[#C9DCEC]">
          {WILD_KINDS.map((k) => <span key={k.kind} className="flex items-center gap-1"><b style={{ color: k.colour }}>{k.letter}</b>{k.kind}s</span>)}
          <span className="text-[#577390]">{wildHint === "zoom" ? "zoom in to see sightings" : wildHint === "error" ? "sightings out of reach, try again" : wildHint === "none" ? "none seen here yet" : "latest confirmed sightings · iNaturalist"}</span>
        </div>
      )}
      {!secret && sewageOn && sewageCount !== null && <p data-testid="map-sewage-hint" className="absolute bottom-48 left-1/2 z-[1000] -translate-x-1/2 whitespace-nowrap rounded-full bg-[#0B1724]/90 px-3 py-1.5 font-mono text-[10px] text-[#FCA5A5]">{sewageCount < 0 ? "sewage reports are out of reach right now" : sewageCount ? `${sewageCount} visitor sewage report${sewageCount === 1 ? "" : "s"} in the last 7 days` : "no sewage reported by visitors in the last 7 days"}</p>}
      {!secret && wsOn && wsCount !== null && <p data-testid="map-watersports-hint" className="absolute bottom-40 left-1/2 z-[1000] -translate-x-1/2 whitespace-nowrap rounded-full bg-[#0B1724]/90 px-3 py-1.5 font-mono text-[10px] text-[#67E8F9]">{wsCount < 0 ? "watersports places are out of reach right now" : wsCount ? `${wsCount} watersports clubs and hire places · more appear as people open beach pages` : "no watersports places found yet · they appear as people open beach pages"}</p>}
      {!secret && schoolsOn && schoolCount !== null && <p data-testid="map-surf-schools-hint" className="absolute bottom-32 left-1/2 z-[1000] -translate-x-1/2 whitespace-nowrap rounded-full bg-[#0B1724]/90 px-3 py-1.5 font-mono text-[10px] text-[#86EFAC]">{schoolCount < 0 ? "surf schools are out of reach right now" : schoolCount ? `${schoolCount} surf school${schoolCount > 1 ? "s" : ""} listed on Tide · tap a pin for lesson times and prices` : "no surf schools have listed yet · schools can add themselves on any beach page"}</p>}
      {!secret && swellsOn && swellCount !== null && <p data-testid="map-swells-hint" className="absolute bottom-40 left-1/2 z-[1000] -translate-x-1/2 whitespace-nowrap rounded-full bg-[#0B1724]/90 px-3 py-1.5 font-mono text-[10px] text-[#FDBA74]">{swellCount < 0 ? "swell forecasts are out of reach right now" : `${swellCount} beaches with swells of 2.5 m or more this week · tap a ring`}</p>}
      {!secret && wrecksOn && wreckHint && <p data-testid="map-wreck-hint" className="absolute bottom-28 left-1/2 z-[1000] -translate-x-1/2 whitespace-nowrap rounded-full bg-[#0B1724]/90 px-3 py-1.5 font-mono text-[10px] text-[#C9DCEC]">{wreckHint === "zoom" ? "zoom in on a stretch of coast to see its shipwrecks" : wreckHint === "error" ? "shipwrecks are out of reach right now, try again in a moment" : "no shipwrecks mapped here yet"}</p>}
      {!secret && foodOn && foodHint && <p data-testid="map-food-hint" className="absolute bottom-36 left-1/2 z-[1000] -translate-x-1/2 whitespace-nowrap rounded-full bg-[#0B1724]/90 px-3 py-1.5 font-mono text-[10px] text-[#C9DCEC]">{foodHint === "zoom" ? "zoom in on a beach to see its cafés, pubs and restaurants" : "no cafés, pubs or restaurants mapped near beaches here"}</p>}
      {!secret && eventsOn && spot && <EventsPanel s={spot} onClose={() => setSpot(null)} />}
      {!secret && eventsOn && <EventsSearching name={evSearch} />}
      {!secret && eventsOn && <p data-testid="map-events-hint" className="absolute left-1/2 top-[4.5rem] z-[1000] -translate-x-1/2 whitespace-nowrap rounded-full bg-[#0B1724]/80 px-3 py-1 font-mono text-[9px] text-[#8BA2B9]">{zoom < 10 ? "zoom in on a stretch of coast to look up its events" : "events from local websites"}</p>}
      {secret && <div className="absolute bottom-5 left-1/2 z-[1000] -translate-x-1/2"><MapSearch placesOnly placeholder="town or country" onPick={(h) => map?.flyTo([h.lat, h.lon], h.zoom, { duration: 1.4 })} /></div>}
      {secret && <NaturistTop onPick={(s) => { map?.flyTo([s.lat, s.lon], 12, { duration: 1.4 }); setNude(s); }} />}
      {secret && nude && <NaturistCard s={nude} onClose={() => setNude(null)} />}
      {!secret && cam && <WebcamViewer cam={cam} onClose={() => setCam(null)} />}
      {!secret && camsOn && <p data-testid="map-cams-credit" className="absolute bottom-1 left-1/2 z-[1000] -translate-x-1/2 font-mono text-[9px] text-[#577390]">webcams by <a href="https://www.windy.com/" target="_blank" rel="noreferrer" className="underline">windy.com</a></p>}
      {!secret && wavesOn && waves?.length === 0 && <p data-testid="map-wave-empty" className="absolute left-1/2 top-24 z-[1000] -translate-x-1/2 rounded-full bg-[#0B1724]/90 px-4 py-2 font-mono text-[11px] text-[#8BA2B9]">wave readings are out of reach right now</p>}
      {!secret && active && <PhotoPanel p={active} onClose={() => setActive(null)} onFull={(c) => {
        const list = placed.filter((x) => x.i === active.i || kmBetween(c, [x.lat, x.lon]) <= BEACH_KM);
        setFull({ list, start: list.findIndex((x) => x.i === active.i) });
      }} />}
      {!secret && full && (
        <Lightbox start={full.start} onClose={() => setFull(null)}
          slides={full.list.map((x) => ({ url: x.url, title: cleanTitle(x.title), credit: [x.artist, x.license].filter(Boolean).join(" · ") }))} />
      )}
    </div>
  );
}
