import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import L from "leaflet";
import { Circle, Marker, Tooltip } from "react-leaflet";
import { ExternalLink, Info, X } from "lucide-react";
import { api } from "../lib/api";

export interface SharkSpot { place: string; lat: number; lon: number; date: string; reports: { title: string; url: string; source?: string | null; date: string }[]; beaches: { slug: string; name: string; km: number }[] }

const icon = L.divIcon({ className: "", iconSize: [26, 26], iconAnchor: [13, 13],
  html: '<span class="tide-shark"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M3 18c3-1 6-1 9 0s6 1 9 0v2c-3 1-6 1-9 0s-6-1-9 0zM12 16c-1-5 1-10 6-13-1 4-1 9 1 13z"/></svg></span>' });
const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

export function useSharks(on: boolean) {
  const [spots, setSpots] = useState<SharkSpot[] | null>(null);
  useEffect(() => { if (on) api<{ items: SharkSpot[] }>("/shark-map").then((r) => setSpots(r.items)).catch(() => setSpots([])); }, [on]);
  return spots;
}

export function SharkLayer({ spots, onPick }: { spots: SharkSpot[]; onPick: (s: SharkSpot) => void }) {
  return (
    <>
      {spots.map((s) => (
        <span key={`${s.lat},${s.lon}`}>
          <Circle center={[s.lat, s.lon]} radius={25000} pathOptions={{ color: "#FCA5A5", weight: 1, opacity: 0.6, fillOpacity: 0.06, dashArray: "4 6" }} />
          <Marker position={[s.lat, s.lon]} icon={icon} zIndexOffset={700} eventHandlers={{ click: () => onPick(s) }}>
            <Tooltip direction="top" offset={[0, -12]} className="tide-tip"><span className="font-mono text-[11px]">shark report · {s.place.split(",")[0]} · {day(s.date)}</span></Tooltip>
          </Marker>
        </span>
      ))}
    </>
  );
}

export function SharkPanel({ s, onClose }: { s: SharkSpot; onClose: () => void }) {
  return (
    <aside data-testid="map-shark-panel" className="tide-rise absolute bottom-4 left-4 right-4 z-[1001] max-h-[70vh] overflow-y-auto rounded-2xl border border-[#1E3A57] bg-[#0B1724]/95 p-4 backdrop-blur-xl sm:bottom-auto sm:left-auto sm:right-6 sm:top-20 sm:w-[380px]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-[#FCA5A5]">recent shark report</p>
          <h2 data-testid="map-shark-place" className="mt-1 font-display text-lg font-semibold leading-snug">{s.place}</h2>
        </div>
        <button data-testid="map-shark-close-btn" onClick={onClose} aria-label="Close" className="rounded-full bg-[#070F18]/70 p-1.5 hover:bg-[#070F18]"><X size={16} /></button>
      </div>
      <p data-testid="map-shark-notice" className="mt-3 flex gap-2 rounded-xl bg-[#070F18]/70 p-3 text-xs leading-relaxed text-[#C9DCEC]">
        <Info size={14} className="mt-0.5 shrink-0 text-[#7DD3FC]" />
        <span>News reported a shark encounter near here on {day(s.date)}. Shark bites are very rare, and one report doesn't mean the water is unsafe now. Before you go in, check the beach's flags, lifeguards and any local closure notices.</span>
      </p>
      <ul className="mt-3 space-y-2">
        {s.reports.map((r) => (
          <li key={r.url}><a href={r.url} target="_blank" rel="noreferrer" className="group block text-sm text-[#F0F9FF] hover:text-[#FECACA]">{r.title}
            <span className="flex items-center gap-1 font-mono text-[10px] text-[#577390]">{r.source} · {day(r.date)} <ExternalLink size={9} /></span></a></li>
        ))}
      </ul>
      {!!s.beaches.length && (
        <div className="mt-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#8BA2B9]">beaches within 25 km</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {s.beaches.map((b) => <Link key={b.slug} to={`/beach/${b.slug}`} data-testid={`map-shark-beach-${b.slug}`} className="rounded-full border border-[#1E3A57] px-2.5 py-1 text-[11px] text-[#C9DCEC] hover:border-[#7DD3FC]">{b.name} · {b.km} km</Link>)}
          </div>
        </div>
      )}
      <p className="mt-3 text-[10px] text-[#577390]">places are taken from news reports and may be approximate</p>
    </aside>
  );
}
