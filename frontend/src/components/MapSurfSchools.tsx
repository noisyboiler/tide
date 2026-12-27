import { useEffect, useState } from "react";
import { Marker, Popup, useMap } from "react-leaflet";
import { Link } from "react-router-dom";
import L from "leaflet";
import { api } from "../lib/api";

interface P { id: string; slug: string; beach: string; name: string; website: string; lessons: string; lat: number; lon: number; price_from?: number | null; currency?: string; board_hire?: boolean; hire_from?: number | null }
const money = (v: number, c = "GBP") => new Intl.NumberFormat("en", { style: "currency", currency: c, maximumFractionDigits: v % 1 ? 2 : 0 }).format(v);
const icon = (label: string) => L.divIcon({ className: "", iconSize: [0, 0], iconAnchor: [0, 0],
  html: `<span style="position:absolute;transform:translate(-50%,-100%);white-space:nowrap;padding:3px 8px;border-radius:9999px;background:#4ADE80;color:#070F18;font:700 11px ui-monospace,monospace;border:2px solid #fff;box-shadow:0 0 10px #4ADE80">${label}</span>` });

export function SurfSchoolLayer({ onCount }: { onCount: (n: number | null) => void }) {
  const [items, setItems] = useState<P[]>([]);
  const map = useMap();
  useEffect(() => {
    api<{ items: P[] }>("/surf-school-pins").then((r) => {
      setItems(r.items);
      onCount(r.items.length);
      if (r.items.length) map.flyToBounds(L.latLngBounds(r.items.map((x) => [x.lat, x.lon] as [number, number])).pad(0.3), { duration: 1.2, maxZoom: 11 });
    }).catch(() => onCount(-1));
    return () => onCount(null);
  }, [map, onCount]);
  return <>{items.map((x, i) => {
    const offset = items.slice(0, i).filter((y) => y.slug === x.slug).length * 0.0015;
    return (
      <Marker key={x.id} position={[x.lat + offset, x.lon]} icon={icon(x.price_from != null ? `surf · ${money(x.price_from, x.currency)}` : "surf school")} zIndexOffset={900}>
        <Popup className="tide-pop" closeButton={false}><div data-testid={`map-surf-school-${i}`} className="p-1 text-sm text-[#070F18]"><a href={x.website} target="_blank" rel="noopener noreferrer nofollow ugc"><b>{x.name}</b></a>
          <p className="text-[11px] opacity-80">lessons: {x.lessons}</p>
          {x.price_from != null && <p className="text-[11px]">lessons from {money(x.price_from, x.currency)}</p>}
          {x.board_hire && <p className="text-[11px]">board hire{x.hire_from != null ? ` from ${money(x.hire_from, x.currency)}` : ""}</p>}
          <Link to={`/beach/${x.slug}`} className="text-[11px]">at {x.beach} →</Link></div></Popup>
      </Marker>
    );
  })}</>;
}
