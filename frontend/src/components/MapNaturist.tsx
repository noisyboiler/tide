import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import L from "leaflet";
import { Marker, Tooltip, useMap, useMapEvents } from "react-leaflet";
import { Navigation, Search, X } from "lucide-react";
import { api } from "../lib/api";
import { directionsUrl } from "../lib/directions";
import { NaturistCam } from "./NaturistCam";

export interface NudeSpot { name: string; lat: number; lon: number; nudism: string; km: number | null; photo?: string; artist?: string; license?: string; slug?: string }

const LABEL: Record<string, string> = { designated: "official naturist beach", yes: "naturism allowed", customary: "naturism customary" };
const pin = L.divIcon({ className: "", iconSize: [24, 24], iconAnchor: [12, 12], html: '<span class="tide-acc" style="background:#FDBA74;font:700 11px monospace;color:#070F18">N</span>' });

export function NaturistLayer({ onCount, onPick }: { onCount: (n: number | null) => void; onPick: (s: NudeSpot) => void }) {
  const map = useMap();
  const [spots, setSpots] = useState<NudeSpot[]>([]);
  const [at, setAt] = useState(() => map.getCenter());
  useMapEvents({ moveend: () => { const c = map.getCenter(); if (Math.abs(c.lat - at.lat) > 1 || Math.abs(c.lng - at.lng) > 1.5) setAt(c); } });
  useEffect(() => {
    onCount(null);
    api<{ items: NudeSpot[] }>(`/naturist-beaches?lat=${at.lat.toFixed(2)}&lon=${(((at.lng + 540) % 360) - 180).toFixed(2)}`)
      .then((r) => { setSpots(r.items); onCount(r.items.length); }).catch(() => onCount(0));
  }, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      {spots.map((s, i) => (
        <Marker key={`${s.lat},${s.lon}`} position={[s.lat, s.lon]} icon={pin} zIndexOffset={700} eventHandlers={{ click: () => onPick(s) }}>
          <Tooltip direction="top" offset={[0, -12]} className="tide-tip"><span data-testid={`map-naturist-pin-${i}`} className="font-mono text-[11px]"><b>{s.name}</b><br />tap for photo, cam and directions</span></Tooltip>
        </Marker>
      ))}
    </>
  );
}

export function NaturistCard({ s, onClose }: { s: NudeSpot; onClose: () => void }) {
  return (
    <div className="absolute bottom-24 left-1/2 z-[1100] w-[min(360px,92vw)] -translate-x-1/2 sm:bottom-auto sm:left-auto sm:right-4 sm:top-20 sm:translate-x-0">
    <div data-testid="map-naturist-card" className="tide-rise relative overflow-hidden rounded-3xl border border-[#FDBA74]/40 bg-[#070F18]/95 backdrop-blur-xl">
      <button onClick={onClose} data-testid="map-naturist-card-close" aria-label="Close" className="absolute right-3 top-3 z-10 rounded-full bg-[#070F18]/80 p-1.5 text-[#C9DCEC] hover:text-white"><X size={14} /></button>
      {s.photo ? <figure>
          <img src={s.photo} alt={`${s.name}${s.artist ? `, photo by ${s.artist}` : ""}`} data-testid="map-naturist-card-photo" className="aspect-[16/9] w-full object-cover" />
          {s.artist && <figcaption className="px-4 pt-1 font-mono text-[9px] text-[#5C7690]">© {s.artist}{s.license ? `, ${s.license}` : ""} · Wikimedia Commons</figcaption>}
        </figure>
        : <div className="aspect-[16/9] w-full bg-[#0B1724]" />}
      <div className="p-4 pt-2">
        <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-[#FDBA74]">{LABEL[s.nudism] || "naturism allowed"}</p>
        <p data-testid="map-naturist-card-name" className="mt-0.5 font-display text-lg font-semibold leading-snug">{s.name}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <NaturistCam lat={s.lat} lon={s.lon} testId="map-naturist-card-cam" />
          <a href={directionsUrl(s.lat, s.lon, s.name)} target="_blank" rel="noreferrer" data-testid="map-naturist-card-directions" className="flex items-center gap-1 rounded-full border border-[#1E3A57] px-3 py-1.5 font-mono text-[11px] text-[#7DD3FC] hover:border-[#38BDF8]"><Navigation size={11} /> directions</a>
          {s.slug && <Link to={`/beach/${s.slug}`} data-testid="map-naturist-card-beach" className="rounded-full border border-[#1E3A57] px-3 py-1.5 font-mono text-[11px] text-[#C9DCEC] hover:border-[#FDBA74]">tides & beach →</Link>}
        </div>
        <p className="mt-3 text-[11px] text-[#8BA2B9]">rules change, follow local signs and be respectful</p>
      </div>
    </div>
    </div>
  );
}

export function NaturistExit() {
  const [q, setQ] = useState("");
  useEffect(() => { if (q.trim().toLowerCase() === "nude") window.location.assign("/"); }, [q]);
  return (
    <label className="flex w-[min(320px,80vw)] items-center gap-2.5 rounded-full border border-[#FDBA74]/40 bg-[#070F18]/85 px-4 py-2.5 backdrop-blur-xl focus-within:border-[#FDBA74]">
      <Search size={15} className="shrink-0 text-[#FDBA74]" />
      <input data-testid="map-naturist-exit-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="search"
        aria-label="Search" className="w-full bg-transparent text-sm text-[#F0F9FF] outline-none placeholder:text-[#8BA2B9]" />
    </label>
  );
}
