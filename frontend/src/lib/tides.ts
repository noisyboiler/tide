import { api } from "./api";

export interface Tides {
  saved_at?: string;
  timezone: string;
  utc_offset_seconds: number;
  levels: { time: string; height: number }[];
  events: { type: "high" | "low"; time: string; height: number }[];
  date?: string | null;
  dates?: string[];
  sunrise?: string | null;
  sunset?: string | null;
}

const cache = new Map<string, Promise<Tides | null>>();

export function tidesFor(lat: number, lon: number, day = 0): Promise<Tides | null> {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)},${day}`;
  const get = () => api<Tides>(`/tides?lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}&day=${day}`);
  if (!cache.has(key)) cache.set(key, get().catch(() => new Promise((ok) => setTimeout(ok, 2500 + Math.random() * 2000)).then(get)).catch(() => { cache.delete(key); return null; }));
  return cache.get(key) as Promise<Tides | null>;
}

export const placeHour = (offsetSeconds: number) => {
  const d = new Date(Date.now() + offsetSeconds * 1000);
  return d.getUTCHours() + d.getUTCMinutes() / 60;
};
