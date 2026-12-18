import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, MapPin, Minus, Plus, Shuffle, X } from "lucide-react";
import { Bg, loadBackgrounds } from "../components/RotatingBackground";
import { formatCoords } from "../components/PhotoMap";
import { usePageMeta } from "../lib/seo";

type Placed = Bg & { lat: number; lon: number; i: number };
const ZOOMS = [1, 2, 3, 4];

function PhotoPanel({ p, onClose }: { p: Placed; onClose: () => void }) {
  return (
    <aside data-testid="map-photo-panel" className="tide-rise absolute bottom-4 left-4 right-4 z-30 max-h-[70vh] overflow-y-auto rounded-2xl border border-[#1E3A57] bg-[#0B1724]/95 backdrop-blur-xl sm:bottom-auto sm:left-auto sm:right-6 sm:top-20 sm:w-[380px] sm:max-h-[calc(100vh-6rem)]">
      <div className="relative">
        <img src={p.url.replace("/1920px-", "/960px-")} alt={p.title} className="aspect-[16/10] w-full object-cover" data-testid="map-photo-image" />
        <button data-testid="map-photo-close-btn" onClick={onClose} aria-label="Close" className="absolute right-3 top-3 rounded-full bg-[#070F18]/70 p-1.5 backdrop-blur-md hover:bg-[#070F18]"><X size={16} /></button>
      </div>
      <div className="space-y-3 p-4">
        <h2 className="font-display text-lg font-semibold leading-snug" data-testid="map-photo-title">{p.title.split(" -- ")[0].replace(/_/g, " ")}</h2>
        <p className="flex items-center gap-1.5 font-mono text-xs text-[#8BA2B9]"><MapPin size={13} className="text-[#FF6B6B]" />{formatCoords(p.lat, p.lon)}</p>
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

  useEffect(() => {
    loadBackgrounds().then(setList);
  }, []);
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
            <p className="font-mono text-[10px] text-[#8BA2B9]" data-testid="map-count">{placed.length} coastal photos · tap a dot</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button data-testid="map-random-btn" onClick={random} aria-label="Show a random photo" className={zoomBtn}><Shuffle size={16} /></button>
          <button data-testid="map-zoom-out-btn" onClick={() => setZoom((z) => Math.max(0, z - 1))} disabled={zoom === 0} aria-label="Zoom out" className={zoomBtn}><Minus size={16} /></button>
          <button data-testid="map-zoom-in-btn" onClick={() => setZoom((z) => Math.min(ZOOMS.length - 1, z + 1))} disabled={zoom === ZOOMS.length - 1} aria-label="Zoom in" className={zoomBtn}><Plus size={16} /></button>
        </div>
      </header>
      <div className="absolute inset-0 overflow-auto pt-16" data-testid="map-scroll">
        <div className="relative mx-auto aspect-[2/1]" style={{ width: `max(${ZOOMS[zoom] * 100}%, ${ZOOMS[zoom] * 160}vh)` }}>
          <img src="/world-map.png" alt="World map" className="h-full w-full select-none" draggable={false} />
          {placed.map((p) => {
            const on = active?.i === p.i;
            return (
              <button key={p.i} data-testid={`map-dot-${p.i}`} onClick={() => setActive(p)} aria-label={`Photo at ${formatCoords(p.lat, p.lon)}`} title={p.title}
                className="group absolute -translate-x-1/2 -translate-y-1/2 p-1.5"
                style={{ left: `${((p.lon + 180) / 360) * 100}%`, top: `${((90 - p.lat) / 180) * 100}%` }}>
                <span className={`block rounded-full border transition-transform group-hover:scale-150 ${on ? "h-3.5 w-3.5 border-white bg-[#FF6B6B] shadow-[0_0_14px_#FF6B6B]" : "h-2 w-2 border-[#070F18] bg-[#38BDF8]"}`} />
              </button>
            );
          })}
        </div>
      </div>
      {active && <PhotoPanel p={active} onClose={() => setActive(null)} />}
    </div>
  );
}
