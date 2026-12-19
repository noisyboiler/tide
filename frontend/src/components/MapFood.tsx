import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { Marker, Popup, Tooltip, useMap, useMapEvents } from "react-leaflet";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { directionsUrl } from "../lib/directions";
import { useWeather } from "../lib/weather";
import { OpenTag } from "./BeachFood";

interface Food { name: string; kind: string; lat: number; lon: number; website?: string | null; hours?: string | null; beach: string; beach_slug: string; km: number }

const SVG: Record<string, string> = {
  cup: '<path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M16 10h2a2 2 0 0 1 0 4h-2"/><path d="M8 3v3M12 3v3"/>',
  glass: '<path d="M7 3h10l-1 8a4 4 0 0 1-8 0z"/><path d="M12 15v6M8 21h8"/>',
  plate: '<path d="M6 3v7a2 2 0 0 0 4 0V3M8 10v11M17 3c-2 2-2 6 0 8v10"/>',
};
const glyph = (k: string) => (k === "café" || k === "ice cream" ? "cup" : k === "pub" || k === "bar" ? "glass" : "plate");
const icons: Record<string, L.DivIcon> = {};
const iconFor = (k: string) => (icons[glyph(k)] ||= L.divIcon({ className: "", iconSize: [22, 22], iconAnchor: [11, 11],
  html: `<span class="tide-food tide-food-${glyph(k)}"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${SVG[glyph(k)]}</svg></span>` }));
const pill = "rounded-full border border-[#CBD5E1] px-2 py-0.5 font-mono text-[10px] text-[#0369A1] hover:border-[#0369A1]";

function FoodPopup({ f }: { f: Food }) {
  const w = useWeather(f.lat, f.lon);
  return (
    <span data-testid="map-food-popup" className="flex flex-col gap-1.5 p-1">
      <b className="text-sm">{f.name}</b>
      <span className="font-mono text-[10px] text-[#475569]">{f.kind} · {Math.max(1, Math.round((f.km * 1.3) / 4.8 * 60))} min walk to <Link to={`/beach/${f.beach_slug}`} className="underline">{f.beach}</Link></span>
      <OpenTag hours={f.hours} offset={w?.utc_offset_seconds} testId="map-food-open" />
      <span className="flex flex-wrap gap-1">
        <a href={f.website || `https://www.google.com/search?q=${encodeURIComponent(`${f.name} ${f.beach} ${f.kind}`)}`} target="_blank" rel="noreferrer" className={pill}>{f.website ? "website" : "find website"}</a>
        <a href={directionsUrl(f.lat, f.lon, f.name)} target="_blank" rel="noreferrer" className={pill}>directions</a>
      </span>
    </span>
  );
}

export function FoodLayer({ onZoomHint }: { onZoomHint: (s: "zoom" | "none" | null) => void }) {
  const map = useMap();
  const [items, setItems] = useState<Food[]>([]);
  const req = useRef(0);
  const load = () => {
    const id = ++req.current;
    if (map.getZoom() < 13) { setItems([]); onZoomHint("zoom"); return; }
    const b = map.getBounds();
    api<{ items: Food[] }>(`/food-map?s=${b.getSouth().toFixed(4)}&n=${b.getNorth().toFixed(4)}&w=${Math.max(-180, b.getWest()).toFixed(4)}&e=${Math.min(180, b.getEast()).toFixed(4)}`)
      .then((r) => { if (id === req.current) { setItems(r.items); onZoomHint(r.items.length ? null : "none"); } }).catch(() => {});
  };
  useMapEvents({ moveend: load });
  useEffect(() => { load(); return () => onZoomHint(null); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      {items.map((f) => (
        <Marker key={`${f.lat},${f.lon}`} position={[f.lat, f.lon]} icon={iconFor(f.kind)} zIndexOffset={600}>
          <Tooltip direction="top" offset={[0, -10]} className="tide-tip"><span className="font-mono text-[11px]">{f.name} · {f.kind}</span></Tooltip>
          <Popup className="tide-pop" closeButton={false} offset={[0, -8]}><FoodPopup f={f} /></Popup>
        </Marker>
      ))}
    </>
  );
}
