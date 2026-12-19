import { useEffect, useState } from "react";
import { Polyline, useMap } from "react-leaflet";
import { Footprints, X } from "lucide-react";
import { api } from "../lib/api";

interface RouteGeo { id: number; name: string; lines: [number, number][][] }

export function useWalkRoute(id: string | null, lat: number, lon: number) {
  const [route, setRoute] = useState<RouteGeo | null | undefined>(undefined);
  useEffect(() => {
    if (!id) { setRoute(undefined); return; }
    setRoute(undefined);
    api<RouteGeo>(`/walk-route/${id}?lat=${lat.toFixed(3)}&lon=${lon.toFixed(3)}`).then(setRoute).catch(() => setRoute(null));
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  return route;
}

export function RouteLines({ route }: { route: RouteGeo }) {
  const map = useMap();
  useEffect(() => {
    const pts = route.lines.flat();
    if (pts.length) map.fitBounds(pts, { padding: [60, 60], maxZoom: 15 });
  }, [route, map]);
  return (
    <>
      {route.lines.map((l, i) => <Polyline key={`h${i}`} positions={l} pathOptions={{ color: "#070F18", weight: 8, opacity: 0.55 }} interactive={false} />)}
      {route.lines.map((l, i) => <Polyline key={i} positions={l} pathOptions={{ color: "#A3E635", weight: 4, opacity: 0.95, dashArray: "1 0" }} interactive={false} />)}
    </>
  );
}

export function RouteChip({ route, onClose }: { route: RouteGeo | null | undefined; onClose: () => void }) {
  return (
    <div data-testid="map-route-chip" className="absolute bottom-32 left-1/2 z-[1000] flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-[#A3E635]/50 bg-[#0B1724]/95 px-4 py-2 font-mono text-[11px] text-[#D9F99D] backdrop-blur-md">
      <Footprints size={13} />
      {route === undefined ? "drawing the walk…" : route === null ? "this walk's map is out of reach right now" : route.name}
      <button data-testid="map-route-close" onClick={onClose} aria-label="Hide the walk" className="ml-1 rounded-full p-0.5 text-[#8BA2B9] hover:text-white"><X size={13} /></button>
    </div>
  );
}
