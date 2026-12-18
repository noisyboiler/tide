import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Loader2, MapPin, Minus, Plus, Shuffle, TreePalm, X } from "lucide-react";
import { api } from "../lib/api";
import { gridKey, kmBetween } from "../lib/geo";
import { scoreColour, SwimScore } from "../components/SwimScore";
import { Lightbox } from "../components/Lightbox";
import { tidyTitle } from "../components/PhotoInfoCard";
import { Bg, loadBackgrounds } from "../components/RotatingBackground";
import { formatCoords } from "../components/PhotoMap";
import { usePageMeta } from "../lib/seo";

type Placed = Bg & { lat: number; lon: number; i: number };
const ZOOMS = [1, 2, 3, 4];
const PIN_GRID = [1.5, 0.75, 0.4, 0.2];

interface NearBeach { name: string; area: string; slug?: string; km: number; lat: number; lon: number }
const BEACH_KM = 5;
interface BeachPin { slug: string; name: string; lat: number; lon: number }
const TEMP_SCALE: [number, string, string][] = [[10, "#3B6FD8", "under 10°"], [15, "#22B8CF", "10–15°"], [20, "#34D399", "15–20°"], [25, "#FBBF24", "20–25°"], [Infinity, "#FF6B6B", "25° +"]];
const tempColour = (t?: number) => (t === undefined ? "#577390" : TEMP_SCALE.find(([max]) => t < max)![1]);

const SCORE_SCALE: [string, string][] = [["#FF6B6B", "under 25"], ["#FB923C", "25–49"], ["#FBBF24", "50–74"], ["#34D399", "75 +"]];

function TempLegend({ colourBy, setColourBy }: { colourBy: "temp" | "score"; setColourBy: (v: "temp" | "score") => void }) {
  const scaleItems: [string, string][] = colourBy === "temp" ? TEMP_SCALE.map(([, c, l]) => [c, l]) : SCORE_SCALE;
  return (
    <div data-testid="map-temp-legend" className="fixed bottom-4 left-4 z-20 rounded-xl border border-[#1E3A57] bg-[#0B1724]/90 px-3 py-2 backdrop-blur-md">
      <div role="radiogroup" aria-label="Colour pins by" data-testid="map-colour-toggle" className="flex gap-1 font-mono text-[9px] uppercase tracking-[0.2em]">
        {([["temp", "sea temperature"], ["score", "swim score"]] as const).map(([v, label]) => (
          <button key={v} role="radio" aria-checked={colourBy === v} data-testid={`map-colour-${v}`} onClick={() => setColourBy(v)}
            className={`rounded-full px-2 py-1 transition-colors ${colourBy === v ? "bg-[#38BDF8] text-[#070F18]" : "text-[#8BA2B9] hover:text-[#F0F9FF]"}`}>{label}</button>
        ))}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
        {scaleItems.map(([c, label]) => (
          <span key={label} className="flex items-center gap-1 font-mono text-[10px] text-[#C9DCEC]"><span className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />{label}</span>
        ))}
        <span className="flex items-center gap-1 font-mono text-[10px] text-[#8BA2B9]"><span className="h-2.5 w-2.5 rounded-full bg-[#577390]" />no reading</span>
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
    <aside data-testid="map-photo-panel" className="tide-rise absolute bottom-4 left-4 right-4 z-30 max-h-[70vh] overflow-y-auto rounded-2xl border border-[#1E3A57] bg-[#0B1724]/95 backdrop-blur-xl sm:bottom-auto sm:left-auto sm:right-6 sm:top-20 sm:w-[380px] sm:max-h-[calc(100vh-6rem)]">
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

export default function ExploreMap() {
  usePageMeta("Coastal photo map · Tide", "Explore hundreds of coastal photos on a world map, from Cornish coves to faraway lighthouses, each with its own tide times.", "/map");
  const [list, setList] = useState<Bg[]>([]);
  const [zoom, setZoom] = useState(0);
  const [active, setActive] = useState<Placed | null>(null);
  const [show, setShow] = useState<"all" | "beaches" | "photos">("all");
  const [full, setFull] = useState<{ list: Placed[]; start: number } | null>(null);

  const [beaches, setBeaches] = useState<BeachPin[]>([]);
  const [total, setTotal] = useState(0);
  const [temps, setTemps] = useState<{ grid: number; temps: Record<string, number> }>({ grid: 0.5, temps: {} });
  const [scores, setScores] = useState<{ grid: number; scores: Record<string, SwimScore> }>({ grid: 0.5, scores: {} });
  const [colourBy, setColourBy] = useState<"temp" | "score">("temp");
  useEffect(() => {
    loadBackgrounds().then(setList);
    api<{ grid: number; temps: Record<string, number> }>("/beach-temps").then(setTemps).catch(() => {});
    api<{ grid: number; scores: Record<string, SwimScore> }>("/swim-scores").then(setScores).catch(() => {});
  }, []);
  useEffect(() => {
    api<{ items: BeachPin[]; total: number }>(`/beach-pins?grid=${PIN_GRID[zoom]}`).then((r) => { setBeaches(r.items); setTotal(r.total); }).catch(() => {});
  }, [zoom]);
  const placed = useMemo(
    () => list.flatMap((b, i) => (typeof b.lat === "number" && typeof b.lon === "number" ? [{ ...b, lat: b.lat, lon: b.lon, i }] : [])),
    [list],
  );
  const random = () => placed.length && setActive(placed[Math.floor(Math.random() * placed.length)]);
  const zoomBtn = "flex h-10 w-10 items-center justify-center rounded-full border border-[#1E3A57] bg-[#0B1724]/90 backdrop-blur-md hover:border-[#38BDF8] disabled:opacity-40";

  return (
    <div className="fixed inset-0 bg-[#050B13] text-[#F0F9FF]" data-testid="explore-map-page">
      <header className="absolute left-0 right-0 top-0 z-30 flex items-center justify-between gap-3 bg-gradient-to-b from-[#050B13] to-transparent px-4 py-3">
        <div className="flex items-center gap-3">
          <Link to="/" data-testid="map-back-btn" aria-label="Back to Tide" className="rounded-full border border-[#1E3A57] bg-[#0B1724]/90 p-2 hover:border-[#38BDF8]"><ArrowLeft size={18} /></Link>
          <div>
            <h1 className="font-display text-lg font-semibold">Coast map</h1>
            <p className="font-mono text-[10px] text-[#8BA2B9]" data-testid="map-count">{placed.length} coastal photos · {total.toLocaleString()} beaches{beaches.length < total ? ", zoom in for more" : ""} · tap a dot or a pin</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div role="radiogroup" aria-label="Show on map" data-testid="map-filter" className="flex rounded-full border border-[#1E3A57] bg-[#0B1724] p-0.5 font-mono text-[11px]">
            {(["all", "beaches", "photos"] as const).map((v) => (
              <button key={v} role="radio" aria-checked={show === v} data-testid={`map-filter-${v}`} onClick={() => { setShow(v); setActive(null); }}
                className={`rounded-full px-3 py-1.5 transition-colors ${show === v ? "bg-[#38BDF8] text-[#070F18]" : "text-[#8BA2B9] hover:text-[#F0F9FF]"}`}>{v}</button>
            ))}
          </div>
          <button data-testid="map-random-btn" onClick={random} disabled={show === "beaches"} aria-label="Show a random photo" className={zoomBtn}><Shuffle size={16} /></button>
          <button data-testid="map-zoom-out-btn" onClick={() => setZoom((z) => Math.max(0, z - 1))} disabled={zoom === 0} aria-label="Zoom out" className={zoomBtn}><Minus size={16} /></button>
          <button data-testid="map-zoom-in-btn" onClick={() => setZoom((z) => Math.min(ZOOMS.length - 1, z + 1))} disabled={zoom === ZOOMS.length - 1} aria-label="Zoom in" className={zoomBtn}><Plus size={16} /></button>
        </div>
      </header>
      <div className="absolute inset-0 overflow-auto pt-16" data-testid="map-scroll">
        <div className="relative mx-auto aspect-[2/1]" style={{ width: `max(${ZOOMS[zoom] * 100}%, ${ZOOMS[zoom] * 160}vh)` }}>
          <img src="/world-map.png" alt="World map" className="h-full w-full select-none" draggable={false} />
          {show !== "beaches" && placed.map((p) => {
            const on = active?.i === p.i;
            return (
              <button key={p.i} data-testid={`map-dot-${p.i}`} onClick={() => setActive(p)} aria-label={`Photo at ${formatCoords(p.lat, p.lon)}`} title={p.title}
                className="group absolute -translate-x-1/2 -translate-y-1/2 p-1.5"
                style={{ left: `${((p.lon + 180) / 360) * 100}%`, top: `${((90 - p.lat) / 180) * 100}%` }}>
                <span className={`block rounded-full border transition-transform group-hover:scale-150 ${on ? "h-3.5 w-3.5 border-white bg-[#FF6B6B] shadow-[0_0_14px_#FF6B6B]" : "h-2 w-2 border-[#070F18] bg-[#38BDF8]"}`} />
              </button>
            );
          })}
          {show !== "photos" && beaches.map((b) => { const t = temps.temps[gridKey(b.lat, b.lon, temps.grid)]; const sc = scores.scores[gridKey(b.lat, b.lon, scores.grid)]?.score; const c = colourBy === "temp" ? tempColour(t) : sc === undefined ? "#577390" : scoreColour(sc); return (
            <Link key={b.slug} to={`/beach/${b.slug}`} data-testid={`map-beach-pin-${b.slug}`} data-temp={t ?? ""} data-score={sc ?? ""} aria-label={`${b.name} beach page${t !== undefined ? `, sea ${t}°C` : ""}${sc !== undefined ? `, swim score ${sc}` : ""}`} title={`${b.name}${t !== undefined ? ` · sea ${t}°C` : ""}${sc !== undefined ? ` · swim score ${sc}` : ""}`}
              className="group absolute z-10 -translate-x-1/2 -translate-y-full"
              style={{ left: `${((b.lon + 180) / 360) * 100}%`, top: `${((90 - b.lat) / 180) * 100}%` }}>
              <span className="flex h-5 w-5 items-center justify-center rounded-full rounded-bl-none border border-white/80 transition-transform -rotate-45 group-hover:scale-125" style={{ background: c, boxShadow: `0 0 10px ${c}99` }}>
                <TreePalm size={10} className="rotate-45 text-white" />
              </span>
              <span className="pointer-events-none absolute bottom-full left-1/2 mb-1 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#0B1724]/95 px-2 py-0.5 text-[10px] opacity-0 transition-opacity group-hover:opacity-100">{b.name}{colourBy === "temp" ? t !== undefined && <span className="ml-1.5 font-mono" style={{ color: c }}>{Math.round(t)}°C</span> : sc !== undefined && <span className="ml-1.5 font-mono" style={{ color: c }}>score {sc}</span>}</span>
            </Link>
          ); })}
        </div>
      </div>
      {show !== "photos" && beaches.length > 0 && <TempLegend colourBy={colourBy} setColourBy={setColourBy} />}
      {active && <PhotoPanel p={active} onClose={() => setActive(null)} onFull={(c) => {
        const list = placed.filter((x) => x.i === active.i || kmBetween(c, [x.lat, x.lon]) <= BEACH_KM);
        setFull({ list, start: list.findIndex((x) => x.i === active.i) });
      }} />}
      {full && (
        <Lightbox start={full.start} onClose={() => setFull(null)}
          slides={full.list.map((x) => ({ url: x.url, title: cleanTitle(x.title), credit: [x.artist, x.license].filter(Boolean).join(" · ") }))} />
      )}
    </div>
  );
}
