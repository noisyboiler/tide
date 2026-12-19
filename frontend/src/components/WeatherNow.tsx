import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Wind } from "lucide-react";
import { api } from "../lib/api";
import { useMyLocation } from "../lib/location";
import { compass, round, useWeather, Weather, weatherLook } from "../lib/weather";
import { WeatherWarning } from "./WeatherWarning";

interface Spot { name: string; lat: number; lon: number; slug?: string }

export function useHomeSpot(focus: Spot | null) {
  const me = useMyLocation();
  const [near, setNear] = useState<Spot | null>(null);
  const ready = me.status === "granted" && me.nameLat !== undefined && me.nameLon !== undefined;
  useEffect(() => {
    if (focus || !ready) return;
    api<{ beach: Spot | null }>(`/events-near?lat=${me.nameLat}&lon=${me.nameLon}`).then((r) => setNear(r.beach)).catch(() => {});
  }, [focus, ready, me.nameLat, me.nameLon]);
  return focus || near;
}

function useLocalArea(skip: boolean): Spot | null {
  const me = useMyLocation();
  const [name, setName] = useState<string | null>(null);
  const ready = !skip && me.status === "granted" && me.nameLat !== undefined && me.nameLon !== undefined;
  useEffect(() => {
    if (ready) api<{ name: string | null }>(`/place-name?lat=${me.nameLat}&lon=${me.nameLon}`).then((r) => setName(r.name)).catch(() => {});
  }, [ready, me.nameLat, me.nameLon]);
  return ready ? { name: name ? `around ${name}` : "your area", lat: me.nameLat as number, lon: me.nameLon as number } : null;
}

function summary(w: Weather, label: string) {
  const d = w.days[0];
  if (!d) return "";
  const rain = d.rain != null ? (d.rain >= 60 ? "rain likely" : d.rain >= 30 ? `${d.rain}% chance of rain` : "mostly dry") : "";
  const wind = d.wind >= 40 ? "windy" : d.wind >= 20 ? "breezy" : "light winds";
  return `${label} now. today ${round(d.min)}–${round(d.max)}°, ${[rain, `${wind} up to ${round(d.wind)} km/h`].filter(Boolean).join(", ")}${d.gusts >= 50 ? `, gusts ${round(d.gusts)}` : ""}${d.uv != null && d.uv >= 6 ? `, high UV ${round(d.uv)}` : ""}`;
}

export function WeatherNow({ focus, className = "" }: { focus: Spot | null; className?: string }) {
  const local = useLocalArea(!!focus);
  const spot = focus || local;
  const w = useWeather(spot?.lat, spot?.lon);
  if (!spot || !w) return null;
  const look = weatherLook(w.current.code, w.current.day);
  const body = (
    <>
      <span className="flex items-center gap-2.5">
        <look.Icon size={26} style={{ color: look.c }} />
        <span>
          <span className="block font-mono text-[10px] uppercase tracking-[0.2em] text-[#7DD3FC]">{focus ? `weather at ${spot.name}` : `weather ${spot.name}`}</span>
          <span data-testid="home-weather-now" className="block text-sm font-semibold">{round(w.current.temp)}° {look.label} <span className="font-mono text-[11px] font-normal text-[#C9DCEC]"><Wind size={11} className="inline" /> {round(w.current.wind)} km/h {compass(w.current.wind_dir)}</span></span>
          {!focus && <span data-testid="home-weather-summary" className="block max-w-md text-[11px] leading-snug text-[#C9DCEC]">{summary(w, look.label)}</span>}
        </span>
      </span>
      <span className="flex gap-3">
        {w.days.slice(1, 5).map((d) => {
          const l = weatherLook(d.code);
          return (
            <span key={d.date} className="flex flex-col items-center gap-0.5 text-center" title={l.label}>
              <span className="font-mono text-[9px] uppercase text-[#8BA2B9]">{new Date(`${d.date}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short" })}</span>
              <l.Icon size={15} style={{ color: l.c }} />
              <span className="text-[11px] font-semibold">{round(d.max)}°</span>
            </span>
          );
        })}
      </span>
    </>
  );
  const cls = `${className} flex max-w-2xl flex-wrap items-center justify-between gap-4 rounded-3xl border border-[#1E3A57]/70 bg-[#070F18]/60 px-4 py-3 backdrop-blur-md transition-colors hover:border-[#38BDF8]`;
  return (
    <>
      {spot.slug ? <Link to={`/beach/${spot.slug}`} data-testid="home-weather" className={cls}>{body}</Link> : <div data-testid="home-weather" className={cls}>{body}</div>}
      <WeatherWarning lat={spot.lat} lon={spot.lon} compact />
    </>
  );
}
