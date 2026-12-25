import { useEffect, useState } from "react";
import { Marker, Tooltip } from "react-leaflet";
import { useNavigate } from "react-router-dom";
import L from "leaflet";
import { api } from "../lib/api";

interface Swell { slug: string; name: string; area: string; lat: number; lon: number; wave: number; date: string; period: number | null }

const icon = (h: number) => {
  const size = Math.round(18 + Math.min(h, 10) * 6);
  const col = h >= 6 ? "#F43F5E" : h >= 4 ? "#F97316" : "#FBBF24";
  return L.divIcon({ className: "", iconSize: [size, size], iconAnchor: [size / 2, size / 2],
    html: `<span class="tide-swell" style="--c:${col};width:${size}px;height:${size}px"><b>${h.toFixed(1)}</b></span>` });
};
const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" });

export function SwellLayer({ onCount }: { onCount: (n: number | null) => void }) {
  const [items, setItems] = useState<Swell[]>([]);
  const navigate = useNavigate();
  useEffect(() => {
    api<{ items: Swell[] }>("/big-swells?min_wave=2.5&limit=300").then((r) => { setItems(r.items || []); onCount((r.items || []).length); }).catch(() => onCount(-1));
    return () => onCount(null);
  }, [onCount]);
  return <>{items.map((s) => (
    <Marker key={`sw${s.slug}`} position={[s.lat, s.lon]} icon={icon(s.wave)} zIndexOffset={400} eventHandlers={{ click: () => navigate(`/beach/${s.slug}`) }}>
      <Tooltip direction="top" offset={[0, -14]} className="tide-tip"><span className="font-mono text-[11px]"><b className="text-[#FDBA74]">{s.wave} m swell</b> · {s.name} · {day(s.date)}{s.period ? ` · ${s.period}s` : ""}</span></Tooltip>
    </Marker>
  ))}</>;
}
