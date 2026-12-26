import { useEffect, useState } from "react";
import { Marker, Popup, useMap } from "react-leaflet";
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

interface S { slug: string; name: string; area: string; spills: number; overflows: number; lat?: number; lon?: number }
const rankPin = (i: number) => L.divIcon({ className: "", iconSize: [26, 26], iconAnchor: [13, 13],
  html: `<span data-testid="map-spill-league-pin-${i + 1}" style="display:flex;width:26px;height:26px;align-items:center;justify-content:center;border-radius:9999px;background:#B91C1C;border:2px solid #fff;color:#fff;font:800 11px/1 monospace;box-shadow:0 0 12px #DC2626">${i + 1}</span>` });

export function SpillLeagueLayer() {
  const [items, setItems] = useState<S[]>([]);
  const map = useMap();
  useEffect(() => {
    api<{ items: S[] }>("/water-league?kind=spills").then((r) => {
      const pts = r.items.filter((x) => x.lat != null);
      setItems(pts);
      if (pts.length) map.flyToBounds(L.latLngBounds(pts.map((x) => [x.lat!, x.lon!] as [number, number])).pad(0.2), { duration: 1.2 });
    }).catch(() => {});
  }, [map]);
  return <>{items.map((r, i) => (
    <Marker key={r.slug} position={[r.lat!, r.lon!]} icon={rankPin(i)} zIndexOffset={800 - i}>
      <Popup><div className="text-sm"><b>#{i + 1} worst spill league</b><br /><Link to={`/beach/${r.slug}`}>{r.name}</Link>
        <p className="text-[11px] opacity-70">{r.spills} sewage spills from {r.overflows} storm overflow{r.overflows === 1 ? "" : "s"} within 3 km this year</p></div></Popup>
    </Marker>
  ))}</>;
}
