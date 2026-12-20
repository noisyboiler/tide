import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { googleMapsUrl } from "../lib/maps";
import { diveLevel } from "../lib/dive";
import { Marker, Popup, Tooltip, useMap, useMapEvents } from "react-leaflet";
import { api } from "../lib/api";

interface Wreck { lat: number; lon: number; name: string; date?: string; kind?: string; depth?: string; wiki?: string; about?: string }

const icon = L.divIcon({ className: "", iconSize: [22, 22], iconAnchor: [11, 11],
  html: '<span style="display:flex;width:22px;height:22px;align-items:center;justify-content:center;border-radius:9999px;background:#7C2D12;border:2px solid #FDBA74;color:#FED7AA;font:700 12px monospace">⚓</span>' });

const wikiUrl = (w: string) => { const [lang, ...t] = w.split(":"); return t.length ? `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(t.join(":").replace(/ /g, "_"))}` : `https://en.wikipedia.org/wiki/${encodeURIComponent(w)}`; };

export function WreckLayer({ onHint }: { onHint: (s: "zoom" | "none" | "error" | null) => void }) {
  const map = useMap();
  const [items, setItems] = useState<Wreck[]>([]);
  const req = useRef(0);
  const load = () => {
    const id = ++req.current;
    if (map.getZoom() < 8) {
      api<{ items: Wreck[] }>("/map-wrecks-famous").then((r) => { if (id === req.current) { setItems(r.items); onHint(r.items.length ? null : "zoom"); } }).catch(() => id === req.current && onHint("error"));
      return;
    }
    const b = map.getBounds();
    api<{ items: Wreck[]; error?: string }>(`/map-wrecks?s=${b.getSouth().toFixed(3)}&n=${b.getNorth().toFixed(3)}&w=${Math.max(-180, b.getWest()).toFixed(3)}&e=${Math.min(180, b.getEast()).toFixed(3)}`)
      .then((r) => { if (id === req.current) { setItems(r.items); onHint(r.error ? "error" : r.items.length ? null : "none"); } }).catch(() => id === req.current && onHint("error"));
  };
  useMapEvents({ moveend: load });
  useEffect(() => { load(); return () => onHint(null); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      {items.map((w, i) => (
        <Marker key={`${w.lat},${w.lon}`} position={[w.lat, w.lon]} icon={icon} zIndexOffset={650}>
          <Tooltip direction="top" offset={[0, -10]} className="tide-tip"><span data-testid={`map-wreck-${i}`} className="font-mono text-[11px]">{w.name}{w.date ? ` · sank ${w.date.slice(0, 4)}` : ""}</span></Tooltip>
          <Popup className="tide-pop" closeButton={false} offset={[0, -8]}>
            <span className="flex flex-col gap-1 p-1 text-[#070F18]">
              <b className="text-sm">{w.name}</b>
              <span className="font-mono text-[11px]">{[w.date && `sank ${w.date}`, w.kind, w.depth && `depth ${w.depth}`].filter(Boolean).join(" · ") || "shipwreck"}</span>
              <span className="font-mono text-[11px]" style={{ color: "#334155" }}>dive: {diveLevel(w.depth).label}</span>
              {w.about && <span className="text-[11px]">{w.about}</span>}
              {w.wiki && <a href={wikiUrl(w.wiki)} target="_blank" rel="noreferrer" className="font-mono text-[11px] text-[#0369A1] underline">read its story on Wikipedia</a>}
              <a href={googleMapsUrl(w.lat, w.lon)} target="_blank" rel="noreferrer" data-testid="map-wreck-google-maps" className="block font-mono text-[11px] text-[#0369A1] underline">open in Google Maps</a>
            </span>
          </Popup>
        </Marker>
      ))}
    </>
  );
}
