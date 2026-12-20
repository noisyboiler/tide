import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import L from "leaflet";
import { MapContainer, Marker, TileLayer, Tooltip } from "react-leaflet";
import { ArrowLeft, EyeOff } from "lucide-react";
import { api, mediaUrl } from "../lib/api";

interface Secret { slug: string; name: string; area: string; lat: number; lon: number; photo?: string | null; story?: string }

const icon = (s: Secret) => L.divIcon({
  className: "", iconSize: [40, 40], iconAnchor: [20, 20],
  html: s.photo ? `<img src="${mediaUrl(s.photo)}" alt="" style="width:40px;height:40px;border-radius:9999px;object-fit:cover;border:2px solid #C4B5FD;box-shadow:0 4px 14px rgba(0,0,0,.5)" />`
    : '<span style="display:block;width:22px;height:22px;border-radius:9999px;background:#7C3AED;border:2px solid #C4B5FD"></span>',
});

export default function SecretBeachesMap() {
  const [items, setItems] = useState<Secret[]>([]);
  const navigate = useNavigate();
  useEffect(() => { document.title = "Hidden and secret beaches map · Tide"; api<{ items: Secret[] }>("/secret-beaches?all=true").then((r) => setItems(r.items)).catch(() => {}); }, []);
  return (
    <div data-testid="secret-beaches-map" className="fixed inset-0 bg-[#050B13] text-[#F0F9FF]">
      <MapContainer center={[20, 0]} zoom={2} minZoom={2} maxZoom={17} worldCopyJump zoomControl={false} className="tide-map absolute inset-0">
        <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' />
        {items.map((s, i) => (
          <Marker key={s.slug} position={[s.lat, s.lon]} icon={icon(s)} eventHandlers={{ click: () => navigate(`/beach/${s.slug}`) }}>
            <Tooltip direction="top" offset={[0, -20]} className="tide-tip">
              <span data-testid={`secret-map-pin-${i}`} className="block max-w-[240px] whitespace-normal font-mono text-[11px]">
                {s.photo && <img src={mediaUrl(s.photo)} alt={s.name} className="mb-1 h-24 w-full rounded-lg object-cover" />}
                <b>{s.name}</b><br />{s.area.split(",").slice(-2).join(",").trim()}
                {s.story && <span className="mt-1 block text-[10px] text-[#C9DCEC]">{s.story}</span>}
              </span>
            </Tooltip>
          </Marker>
        ))}
      </MapContainer>
      <header className="pointer-events-none absolute inset-x-0 top-0 z-[1000] flex items-center gap-3 bg-gradient-to-b from-[#050B13] to-transparent p-4">
        <Link to="/" data-testid="secret-map-back" aria-label="Back to Tide" className="pointer-events-auto rounded-full border border-[#1E3A57] bg-[#070F18]/90 p-2 hover:border-[#C4B5FD]"><ArrowLeft size={18} /></Link>
        <div>
          <h1 className="flex items-center gap-2 font-display text-lg font-semibold"><EyeOff size={16} className="text-[#C4B5FD]" /> Hidden and secret beaches</h1>
          <p data-testid="secret-map-count" className="font-mono text-[10px] text-[#8BA2B9]">{items.length ? `${items.length} beaches · tap one to open it` : "finding them…"}</p>
        </div>
      </header>
    </div>
  );
}
