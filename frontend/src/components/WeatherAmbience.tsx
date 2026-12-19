import { useEffect } from "react";
import { setSeaWeather } from "../lib/seaAmbience";
import { useWeather } from "../lib/weather";
import { RainCanvas } from "./RainCanvas";
import { GlassDrops } from "./GlassDrops";

type Mood = "rain" | "storm" | "snow" | "fog" | "cloud" | "sun" | "night" | "drizzle";

const moodOf = (code: number | null, day: number | null): Mood | null => {
  if (code == null) return null;
  if (code >= 95) return "storm";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return "rain";
  if (code >= 51 && code <= 57) return "drizzle";
  if (code === 45 || code === 48) return "fog";
  if (code === 3) return "cloud";
  return day === 0 ? "night" : "sun";
};

export function WeatherAmbience({ lat, lon, className = "fixed inset-0" }: { lat: number; lon: number; className?: string }) {
  const w = useWeather(lat, lon);
  const mood = w ? moodOf(w.current.code, w.current.day) : null;
  const code = w?.current.code ?? 0;
  const gustiness = Math.max(w?.current.wind ?? 0, (w?.current.gusts ?? 0) * 0.7);
  const rain = mood === "drizzle" ? 0.35 : mood === "storm" || [65, 82].includes(code) ? 1 : [63, 81].includes(code) ? 0.8 : mood === "rain" ? 0.6 : 0;
  const windy = Math.min(1, Math.max(0, (gustiness - 15) / 45));
  useEffect(() => {
    if (!w) return;
    setSeaWeather({ rain, wind: windy, thunder: mood === "storm" });
    return () => setSeaWeather(null);
  }, [w, rain, windy, mood]);
  if (!mood || !w) return null;
  const wind = Math.min(w.current.wind ?? 0, 80);
  const slant = `${Math.round(8 + wind / 3)}deg`;
  return (
    <div data-testid="weather-ambience" data-mood={mood} aria-hidden="true" className={`wx pointer-events-none z-[1] overflow-hidden ${className}`} style={{ ["--slant" as string]: slant }}>
      {(mood === "rain" || mood === "storm" || mood === "drizzle") && <><div className="wx-mist" /><RainCanvas intensity={rain} slant={Math.round(4 + wind / 3)} />{rain >= 0.8 && <GlassDrops count={className.includes("fixed") ? 14 : 7} />}</>}
      {mood === "storm" && <div className="wx-flash" />}
      {mood === "snow" && <><div className="wx-snow" /><div className="wx-snow wx-snow-far" /></>}
      {mood === "fog" && <><div className="wx-fog" /><div className="wx-fog wx-fog-2" /></>}
      {(mood === "cloud" || mood === "rain" || mood === "storm" || mood === "drizzle") && <div className="wx-veil" />}
      {mood === "sun" && <div className="wx-sun" />}
      {mood === "night" && <div className="wx-night" />}
    </div>
  );
}
