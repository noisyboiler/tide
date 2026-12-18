import { api } from "./api";

export interface Tides {
  timezone: string;
  utc_offset_seconds: number;
  levels: { time: string; height: number }[];
  events: { type: "high" | "low"; time: string; height: number }[];
  sunrise?: string | null;
  sunset?: string | null;
}

const cache = new Map<string, Promise<Tides | null>>();

export function tidesFor(lat: number, lon: number): Promise<Tides | null> {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  if (!cache.has(key)) cache.set(key, api<Tides>(`/tides?lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}`).catch(() => null));
  return cache.get(key) as Promise<Tides | null>;
}

export const placeHour = (offsetSeconds: number) => {
  const d = new Date(Date.now() + offsetSeconds * 1000);
  return d.getUTCHours() + d.getUTCMinutes() / 60;
};
