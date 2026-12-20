import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import L from "leaflet";
import { Marker, Tooltip, useMap, useMapEvents } from "react-leaflet";
import { api } from "../lib/api";

interface Pin { slug: string; name: string; lat: number; lon: number; note: string }
export type AccessKind = "dogs" | "accessible" | "lifeguards";

const ICONS: Record<AccessKind, { c: string; svg: string }> = {
  dogs: { c: "#FDBA74", svg: '<path d="M10 5.2C10 3.8 8.9 2.5 7.5 2.5S5 3.8 5 5.2 6.1 8 7.5 8 10 6.6 10 5.2zM19 5.2c0-1.4-1.1-2.7-2.5-2.7S14 3.8 14 5.2 15.1 8 16.5 8 19 6.6 19 5.2zM4 11c0-1.2-.9-2.2-2-2.2S0 9.8 0 11s.9 2.5 2 2.5S4 12.2 4 11zM24 11c0-1.2-.9-2.2-2-2.2s-2 1-2 2.2.9 2.5 2 2.5 2-1.3 2-2.5zM12 10c-3.5 0-7 5-7 8.5 0 2.5 2.5 3 4 2.5 1.2-.4 2-.8 3-.8s1.8.4 3 .8c1.5.5 4 0 4-2.5C19 15 15.5 10 12 10z"/>' },
  lifeguards: { c: "#FCA5A5", svg: '<path d="M12 2 4 5v6c0 5 3.4 9.6 8 11 4.6-1.4 8-6 8-11V5l-8-3zm1 14h-2v-3H8v-2h3V8h2v3h3v2h-3v3z"/>' },
  accessible: { c: "#C4B5FD", svg: '<circle cx="12" cy="4" r="2"/><path d="M19 13v-2c-1.5 0-3-.6-4-1.7l-1.3-1.4c-.4-.5-1-.9-1.7-.9-1.1 0-2 .9-2 2v5.6c0 1 .8 1.9 1.9 1.9H15v5h2v-5.5c0-1.1-.9-2-2-2h-3v-3.4c1.3 1.1 3.3 2 5 2.1zM10 20c-1.7 0-3-1.3-3-3 0-1.3.8-2.4 2-2.8v-2.1c-2.3.5-4 2.5-4 4.9 0 2.8 2.2 5 5 5 2.4 0 4.4-1.7 4.9-4h-2.1c-.4 1.2-1.5 2-2.8 2z"/>' },
};
const icon = (k: AccessKind) => L.divIcon({ className: "", iconSize: [26, 26], iconAnchor: [13, 13],
  html: `<span class="tide-acc" style="background:${ICONS[k].c}"><svg width="14" height="14" viewBox="0 0 24 24" fill="#070F18">${ICONS[k].svg}</svg></span>` });

export function AccessLayer({ kind, onCount }: { kind: AccessKind; onCount: (n: { shown: number; checked: number }) => void }) {
  const map = useMap();
  const navigate = useNavigate();
  const [pins, setPins] = useState<Pin[]>([]);
  const req = useRef(0);
  const load = () => {
    const b = map.getBounds(), id = ++req.current;
    api<{ items: Pin[]; checked: number; zoom_in?: boolean }>(`/access-map?kind=${kind}&s=${Math.max(-90, b.getSouth()).toFixed(3)}&n=${Math.min(90, b.getNorth()).toFixed(3)}&w=${Math.max(-540, b.getWest()).toFixed(3)}&e=${Math.min(540, b.getEast()).toFixed(3)}`)
      .then((r) => { if (id === req.current) { setPins(r.items); onCount({ shown: r.items.length, checked: r.zoom_in ? -1 : r.checked }); } }).catch(() => {});
  };
  useMapEvents({ moveend: load });
  useEffect(load, [kind]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      {pins.map((p) => (
        <Marker key={`${kind}${p.slug}`} position={[p.lat, p.lon]} icon={icon(kind)} zIndexOffset={650} eventHandlers={{ click: () => navigate(`/beach/${p.slug}`) }}>
          <Tooltip direction="top" offset={[0, -14]} className="tide-tip"><span className="font-mono text-[11px]"><b>{p.name}</b><br />{p.note}</span></Tooltip>
        </Marker>
      ))}
    </>
  );
}
