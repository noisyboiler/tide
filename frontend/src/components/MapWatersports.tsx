import { useEffect, useState } from "react";
import { Marker, Popup, useMap } from "react-leaflet";
import { Link } from "react-router-dom";
import L from "leaflet";
import { api } from "../lib/api";

const dot = (listed: boolean) => L.divIcon({ className: "", iconSize: [0, 0], iconAnchor: [0, 0],
  html: `<span style="position:absolute;transform:translate(-50%,-50%);width:${listed ? 16 : 12}px;height:${listed ? 16 : 12}px;border-radius:9999px;background:${listed ? "#22D3EE" : "#0EA5E9"};border:2px solid #fff;box-shadow:0 0 8px #22D3EE"></span>` });

interface P { name: string; kind: string; lat: number; lon: number; website?: string | null; phone?: string | null; listed?: boolean; slug?: string; beach?: string; lessons?: string }

export function WatersportsLayer({ onCount }: { onCount: (n: number | null) => void }) {
  const [items, setItems] = useState<P[]>([]);
  const map = useMap();
  useEffect(() => {
    api<{ items: P[] }>("/watersports-pins").then((r) => {
      setItems(r.items);
      onCount(r.items.length);
      const listed = r.items.filter((x) => x.listed);
      if (listed.length) map.flyToBounds(L.latLngBounds(listed.map((x) => [x.lat, x.lon] as [number, number])).pad(0.3), { duration: 1.2, maxZoom: 11 });
    }).catch(() => onCount(-1));
    return () => onCount(null);
  }, [map, onCount]);
  return <>{items.map((x, i) => (
    <Marker key={`${x.name}-${x.lat}-${x.lon}`} position={[x.lat, x.lon]} icon={dot(!!x.listed)} zIndexOffset={x.listed ? 1000 : 850}>
      <Popup className="tide-pop" closeButton={false}><div data-testid={`map-watersport-${i}`} className="p-1 text-sm text-[#070F18]">
        {x.website ? <a href={x.website} target="_blank" rel="noopener noreferrer nofollow"><b>{x.name}</b></a> : <b>{x.name}</b>}
        <p className="text-[11px] opacity-80">{x.kind}{x.listed ? " · listed by the business" : ""}</p>
        {x.lessons && <p className="text-[11px]">{x.lessons}</p>}
        {x.phone && <p className="text-[11px]"><a href={`tel:${x.phone}`}>{x.phone}</a></p>}
        {x.slug && <Link to={`/beach/${x.slug}`} className="text-[11px]">at {x.beach} →</Link>}
      </div></Popup>
    </Marker>))}</>;
}
