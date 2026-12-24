import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSnow, CloudSun, LucideIcon, Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "./api";

export interface Weather {
  saved_at?: string;
  current: { temp: number | null; feels: number | null; code: number | null; day: number | null; wind: number | null; gusts: number | null; wind_dir: number | null; rain_mm: number | null };
  hours: { time: string; temp: number; code: number; rain: number | null; day: number }[];
  days: { date: string; code: number; max: number; min: number; rain: number | null; wind: number; gusts: number; uv: number | null }[];
  warnings?: { level: "danger" | "warn"; kind: string; text: string }[];
  utc_offset_seconds?: number;
}

const seen = new Map<string, { at: number; p: Promise<Weather> }>();
const fetchWeather = (lat: number, lon: number) => {
  const k = `${lat.toFixed(2)},${lon.toFixed(2)}`, hit = seen.get(k);
  if (hit && hit.at > Date.now() - 10 * 60 * 1000) return hit.p;
  const p = api<Weather>(`/weather?lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}`);
  seen.set(k, { at: Date.now(), p });
  p.catch(() => seen.delete(k));
  return p;
};

export function weatherLook(code?: number | null, day: number | null = 1): { Icon: LucideIcon; label: string; c: string } {
  const night = day === 0;
  if (code == null) return { Icon: Cloud, label: "no reading", c: "#8BA2B9" };
  if (code === 0) return night ? { Icon: Moon, label: "clear", c: "#C7D2FE" } : { Icon: Sun, label: "sunny", c: "#FCD34D" };
  if (code <= 2) return night ? { Icon: CloudMoon, label: "partly cloudy", c: "#C7D2FE" } : { Icon: CloudSun, label: "partly cloudy", c: "#FDE68A" };
  if (code === 3) return { Icon: Cloud, label: "cloudy", c: "#C9DCEC" };
  if (code <= 48) return { Icon: CloudFog, label: "fog", c: "#A5B4C8" };
  if (code <= 57) return { Icon: CloudDrizzle, label: "drizzle", c: "#7DD3FC" };
  if (code <= 67 || (code >= 80 && code <= 82)) return { Icon: CloudRain, label: code >= 80 ? "showers" : "rain", c: "#38BDF8" };
  if (code <= 77 || code === 85 || code === 86) return { Icon: CloudSnow, label: "snow", c: "#E0F2FE" };
  return { Icon: CloudLightning, label: "thunderstorms", c: "#FBBF24" };
}

const DIRS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
export const compass = (deg?: number | null) => (deg == null ? "" : DIRS[Math.round(deg / 45) % 8]);
export const round = (v?: number | null) => (v == null ? "–" : Math.round(v));

export function useWeather(lat?: number, lon?: number) {
  const [w, setW] = useState<Weather | null | undefined>(undefined);
  useEffect(() => {
    if (lat == null || lon == null) return;
    let live = true;
    setW(undefined);
    const load = (first: boolean) => fetchWeather(lat, lon).then((d) => live && setW(d)).catch(() => live && first && setW(null));
    load(true);
    const t = setInterval(() => load(false), 15 * 60 * 1000);
    return () => { live = false; clearInterval(t); };
  }, [lat, lon]);
  return w;
}
