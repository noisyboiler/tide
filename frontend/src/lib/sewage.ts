import { useEffect, useState } from "react";
import { api } from "./api";

type Grid = Map<string, [number, number][]>;
let load: Promise<Grid> | null = null;
let loadedAt = 0;
const KM = 3;
const key = (lat: number, lon: number) => `${Math.floor(lat * 20)}:${Math.floor(lon * 20)}`;

function fetchGrid() {
  if (load && Date.now() - loadedAt > 10 * 60 * 1000) load = null;
  if (!load) loadedAt = Date.now();
  load = load || api<{ points: [number, number][] }>("/sewage-now").then((r) => {
    const g: Grid = new Map();
    r.points.forEach((p) => { const k = key(p[0], p[1]); g.set(k, [...(g.get(k) || []), p]); });
    return g;
  }).catch(() => { load = null; return new Map(); });
  return load;
}

const km = (a: number, b: number, c: number, d: number) => {
  const r = Math.PI / 180, h = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};

export function spillsNear(g: Grid | null, lat: number, lon: number) {
  if (!g) return 0;
  let n = 0;
  for (let i = -1; i <= 1; i++) for (let j = -2; j <= 2; j++)
    (g.get(`${Math.floor(lat * 20) + i}:${Math.floor(lon * 20) + j}`) || []).forEach((p) => { if (km(lat, lon, p[0], p[1]) <= KM) n++; });
  return n;
}

export function useSewage() {
  const [g, setG] = useState<Grid | null>(null);
  useEffect(() => {
    let stop = false;
    const get = () => fetchGrid().then((v) => { if (!stop) setG(v); });
    get();
    const t = setInterval(get, 10 * 60 * 1000);
    return () => { stop = true; clearInterval(t); };
  }, []);
  return g;
}
