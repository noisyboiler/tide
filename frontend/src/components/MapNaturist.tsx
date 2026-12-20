import { useEffect, useState } from "react";
import L from "leaflet";
import { Marker, Tooltip, useMap, useMapEvents } from "react-leaflet";
import { api } from "../lib/api";
import { directionsUrl } from "../lib/directions";

interface Spot { name: string; lat: number; lon: number; nudism: string; km: number | null; photo?: string }

const pin = L.divIcon({ className: "", iconSize: [24, 24], iconAnchor: [12, 12], html: '<span class="tide-acc" style="background:#FDBA74;font:700 11px monospace;color:#070F18">N</span>' });

export function NaturistLayer({ onCount }: { onCount: (n: number | null) => void }) {
  const map = useMap();
  const [spots, setSpots] = useState<Spot[]>([]);
  const [at, setAt] = useState(() => map.getCenter());
  useMapEvents({ moveend: () => { const c = map.getCenter(); if (Math.abs(c.lat - at.lat) > 1 || Math.abs(c.lng - at.lng) > 1.5) setAt(c); } });
  useEffect(() => {
    onCount(null);
    api<{ items: Spot[] }>(`/naturist-beaches?lat=${at.lat.toFixed(2)}&lon=${(((at.lng + 540) % 360) - 180).toFixed(2)}`)
      .then((r) => { setSpots(r.items); onCount(r.items.length); }).catch(() => onCount(0));
  }, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      {spots.map((s) => (
        <Marker key={`${s.lat},${s.lon}`} position={[s.lat, s.lon]} icon={pin} zIndexOffset={700} eventHandlers={{ click: () => window.open(directionsUrl(s.lat, s.lon, s.name), "_blank", "noopener") }}>
          <Tooltip direction="top" offset={[0, -12]} className="tide-tip"><span className="font-mono text-[11px]">{s.photo && <img src={s.photo} alt="" className="mb-1 h-24 w-40 rounded-lg object-cover" />}<b>{s.name}</b><br />naturist beach · tap for directions</span></Tooltip>
        </Marker>
      ))}
    </>
  );
}
