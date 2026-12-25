import { useEffect, useState } from "react";
import { Marker, Popup } from "react-leaflet";
import { Link } from "react-router-dom";
import L from "leaflet";
import { api } from "../lib/api";

interface R { id: string; slug: string; beach: string; kind: string; note: string; name: string; created_at: string; lat: number; lon: number }
const pin = L.divIcon({ className: "", iconSize: [18, 18], iconAnchor: [9, 9], html: '<span style="display:block;width:18px;height:18px;border-radius:9999px;background:#EF4444;border:2px solid #fff;box-shadow:0 0 10px #EF4444"></span>' });

export function SewageLayer({ onCount }: { onCount: (n: number | null) => void }) {
  const [items, setItems] = useState<R[]>([]);
  useEffect(() => {
    api<{ items: R[] }>("/sewage-reports/map").then((r) => { setItems(r.items); onCount(r.items.length); }).catch(() => onCount(-1));
    return () => onCount(null);
  }, [onCount]);
  return <>{items.map((r) => (
    <Marker key={r.id} position={[r.lat, r.lon]} icon={pin} zIndexOffset={500}>
      <Popup><div className="text-sm"><b>{r.kind}</b> at <Link to={`/beach/${r.slug}`}>{r.beach}</Link>{r.note && <p>“{r.note}”</p>}
        <p className="text-[11px] opacity-70">{r.name} · {new Date(r.created_at).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · visitor report</p></div></Popup>
    </Marker>
  ))}</>;
}
