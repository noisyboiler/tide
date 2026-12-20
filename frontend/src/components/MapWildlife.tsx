import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { Marker, Popup, Tooltip, useMap, useMapEvents } from "react-leaflet";
import { api } from "../lib/api";

interface Seen { id: number; lat: number; lon: number; kind: "seal" | "dolphin" | "puffin"; name: string; latin: string; date: string | null; url: string; photo: { url: string; credit: string | null } | null }

const STYLE = { seal: ["#475569", "#CBD5E1", "S"], dolphin: ["#0E7490", "#67E8F9", "D"], puffin: ["#9A3412", "#FDBA74", "P"] } as const;
const icons = Object.fromEntries(Object.entries(STYLE).map(([k, [bg, fg, t]]) => [k, L.divIcon({ className: "", iconSize: [20, 20], iconAnchor: [10, 10],
  html: `<span style="display:flex;width:20px;height:20px;align-items:center;justify-content:center;border-radius:9999px;background:${bg};border:2px solid ${fg};color:${fg};font:800 10px monospace">${t}</span>` })]));

export const WILD_KINDS = Object.entries(STYLE).map(([k, [, fg, t]]) => ({ kind: k, colour: fg, letter: t }));

export function WildlifeLayer({ onHint }: { onHint: (s: "zoom" | "none" | "error" | null) => void }) {
  const map = useMap();
  const [items, setItems] = useState<Seen[]>([]);
  const req = useRef(0);
  const load = () => {
    const id = ++req.current;
    if (map.getZoom() < 6) { setItems([]); onHint("zoom"); return; }
    const b = map.getBounds();
    api<{ items: Seen[]; error?: boolean; zoom?: boolean }>(`/map/wildlife?s=${b.getSouth().toFixed(3)}&n=${b.getNorth().toFixed(3)}&w=${Math.max(-180, b.getWest()).toFixed(3)}&e=${Math.min(180, b.getEast()).toFixed(3)}`)
      .then((r) => { if (id === req.current) { setItems(r.items); onHint(r.error ? "error" : r.zoom ? "zoom" : r.items.length ? null : "none"); } })
      .catch(() => id === req.current && onHint("error"));
  };
  useMapEvents({ moveend: load });
  useEffect(() => { load(); return () => onHint(null); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      {items.map((w, i) => (
        <Marker key={w.id} position={[w.lat, w.lon]} icon={icons[w.kind]} zIndexOffset={600}>
          <Tooltip direction="top" offset={[0, -10]} className="tide-tip"><span data-testid={`map-wildlife-${i}`} className="font-mono text-[11px]">{w.name}{w.date ? ` · ${w.date}` : ""}</span></Tooltip>
          <Popup className="tide-pop" closeButton={false} offset={[0, -8]}>
            <span className="flex w-52 flex-col gap-1 p-1 text-[#070F18]">
              {w.photo && <img src={w.photo.url} alt={w.name} title={w.photo.credit || undefined} data-copyright={w.photo.credit || undefined} className="h-28 w-full rounded-md object-cover" />}
              <b className="text-sm first-letter:uppercase">{w.name}</b>
              <span className="font-mono text-[11px] italic">{w.latin}</span>
              <span className="font-mono text-[11px]">seen {w.date || "on an unknown date"}</span>
              {w.photo?.credit && <span className="text-[10px] text-[#475569]">{w.photo.credit}</span>}
              <a href={w.url} target="_blank" rel="noreferrer" data-testid="map-wildlife-link" className="font-mono text-[11px] text-[#0369A1] underline">see the sighting on iNaturalist</a>
            </span>
          </Popup>
        </Marker>
      ))}
    </>
  );
}
