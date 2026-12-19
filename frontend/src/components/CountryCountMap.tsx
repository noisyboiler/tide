import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Globe2 } from "lucide-react";
import { CircleMarker, MapContainer, TileLayer, Tooltip } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { api } from "../lib/api";

interface Country { slug: string; name: string; count: number; lat: number; lon: number }

const radius = (n: number) => Math.min(34, 4 + Math.sqrt(n) * 0.55);
const colour = (n: number) => (n >= 1000 ? "#FF6B6B" : n >= 300 ? "#FBBF24" : n >= 50 ? "#38BDF8" : "#7DD3FC");

export function CountryCountMap() {
  const [items, setItems] = useState<Country[] | null>(null);
  const navigate = useNavigate();
  useEffect(() => { api<{ items: Country[] }>("/country-map").then((r) => setItems(r.items)).catch(() => setItems([])); }, []);
  return (
    <section data-testid="country-count-map" className="mt-10">
      <h2 className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em] text-[#7DD3FC]"><Globe2 size={13} /> beaches around the world</h2>
      <p className="mt-1 text-xs text-[#8BA2B9]">each circle is a country, sized by how many beaches tide knows there. tap one to open it</p>
      <div className="tide-map relative mt-4 h-[340px] overflow-hidden rounded-2xl border border-[#1E3A57] sm:h-[420px]">
        <MapContainer center={[25, 10]} zoom={2} minZoom={1} maxZoom={6} worldCopyJump scrollWheelZoom={false} className="h-full w-full">
          <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' />
          {items?.map((c) => (
            <CircleMarker key={c.slug} center={[c.lat, c.lon]} radius={radius(c.count)} eventHandlers={{ click: () => navigate(`/beaches/${c.slug}`) }}
              pathOptions={{ color: "#070F18", weight: 1, fillColor: colour(c.count), fillOpacity: 0.75 }}>
              <Tooltip direction="top" className="tide-tip" permanent={c.count >= 1500}>
                <span data-testid={`country-count-${c.slug}`} className="font-mono text-[11px]"><b className="text-[#F0F9FF]">{c.name}</b> · {c.count.toLocaleString()}</span>
              </Tooltip>
            </CircleMarker>
          ))}
        </MapContainer>
        {items === null && <p className="absolute inset-0 z-[500] flex items-center justify-center font-mono text-xs text-[#8BA2B9]">counting beaches…</p>}
        <div className="absolute bottom-3 left-3 z-[500] flex gap-3 rounded-lg bg-[#0B1724]/90 px-3 py-1.5 font-mono text-[10px] text-[#C9DCEC]">
          {[["#7DD3FC", "under 50"], ["#38BDF8", "50+"], ["#FBBF24", "300+"], ["#FF6B6B", "1,000+"]].map(([c, l]) => (
            <span key={l} className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />{l}</span>
          ))}
        </div>
      </div>
    </section>
  );
}
