import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import L from "leaflet";
import { Marker, Tooltip, useMap, useMapEvents } from "react-leaflet";
import { ArrowRight, CalendarDays, Loader2, X } from "lucide-react";
import { api } from "../lib/api";
import { Ev, EventCard } from "./EventCard";

export interface EventSpot { slug: string; name: string; area?: string; lat: number; lon: number; events: Ev[]; tz?: string | null }

const evIcon = (s: EventSpot) => L.divIcon({
  className: "", iconSize: [28, 28], iconAnchor: [14, 14],
  html: `<span data-testid="map-event-${s.slug}" class="tide-ev"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg><b>${s.events.length}</b></span>`,
});

export function EventsLayer({ onPick, onSearching }: { onPick: (s: EventSpot) => void; onSearching: (name: string | null) => void }) {
  const map = useMap();
  const [spots, setSpots] = useState<EventSpot[]>([]);
  const req = useRef(0);
  const tried = useRef(new Set<string>());
  const load = () => {
    const b = map.getBounds(), id = ++req.current;
    api<{ items: EventSpot[] }>(`/events-map?s=${Math.max(-90, b.getSouth()).toFixed(3)}&n=${Math.min(90, b.getNorth()).toFixed(3)}&w=${Math.max(-540, b.getWest()).toFixed(3)}&e=${Math.min(540, b.getEast()).toFixed(3)}`)
      .then((r) => id === req.current && setSpots(r.items)).catch(() => {});
  };
  const findHere = () => {
    if (map.getZoom() < 10) return;
    const c = map.getCenter();
    api<{ beach: { slug: string; name: string } | null }>(`/events-near?lat=${c.lat.toFixed(2)}&lon=${c.lng.toFixed(2)}`).then((r) => {
      const b = r.beach;
      if (!b || tried.current.has(b.slug)) return;
      tried.current.add(b.slug);
      api<{ status: string }>(`/beach-pages/${b.slug}/events/search`, { method: "POST" }).then((s) => {
        if (s.status !== "searching") return;
        onSearching(b.name);
        const t = setInterval(() => api<{ status: string }>(`/beach-pages/${b.slug}/events`).then((e) => {
          if (e.status === "searching") return;
          clearInterval(t);
          onSearching(null);
          load();
        }).catch(() => {}), 8000);
      }).catch(() => {});
    }).catch(() => {});
  };
  useMapEvents({ moveend: () => { load(); findHere(); } });
  useEffect(() => { load(); findHere(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      {spots.map((s) => (
        <Marker key={`ev${s.slug}`} position={[s.lat, s.lon]} icon={evIcon(s)} zIndexOffset={600} eventHandlers={{ click: () => onPick(s) }}>
          <Tooltip direction="top" offset={[0, -14]} className="tide-tip"><span className="font-mono text-[11px]"><b className="text-[#F9A8D4]">{s.events.length} beach events</b> near {s.name} · next {s.events[0]?.name}</span></Tooltip>
        </Marker>
      ))}
    </>
  );
}

export function EventsPanel({ s, onClose }: { s: EventSpot; onClose: () => void }) {
  return (
    <aside data-testid="map-events-panel" className="tide-rise absolute bottom-4 left-4 right-4 z-[1001] max-h-[70vh] overflow-y-auto rounded-2xl border border-[#1E3A57] bg-[#0B1724]/95 p-4 backdrop-blur-xl sm:bottom-auto sm:left-auto sm:right-6 sm:top-20 sm:w-[400px] sm:max-h-[calc(100vh-6rem)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#F472B6]"><CalendarDays size={12} /> beach events near</p>
          <h2 data-testid="map-events-beach" className="mt-1 font-display text-lg font-semibold leading-snug">{s.name}</h2>
        </div>
        <button data-testid="map-events-close-btn" onClick={onClose} aria-label="Close" className="rounded-full bg-[#070F18]/70 p-1.5 hover:bg-[#070F18]"><X size={16} /></button>
      </div>
      <div className="mt-3 space-y-2">{s.events.map((e, i) => <EventCard key={`${e.name}-${e.date}`} e={e} i={i} where={s.name} tz={s.tz} />)}</div>
      <Link to={`/beach/${s.slug}`} data-testid="map-events-beach-link" className="mt-3 flex items-center gap-1 text-xs text-[#7DD3FC] hover:underline">tides, swim times and photos for {s.name} <ArrowRight size={13} /></Link>
      <p className="mt-2 text-[10px] text-[#577390]">found by searching local websites. always check details with the organiser before you go</p>
    </aside>
  );
}

export function EventsSearching({ name }: { name: string | null }) {
  if (!name) return null;
  return <p data-testid="map-events-searching" className="absolute left-1/2 top-24 z-[1000] flex -translate-x-1/2 items-center gap-2 rounded-full bg-[#0B1724]/90 px-4 py-2 font-mono text-[11px] text-[#FBCFE8]"><Loader2 size={12} className="animate-spin" /> finding events around {name}…</p>;
}
