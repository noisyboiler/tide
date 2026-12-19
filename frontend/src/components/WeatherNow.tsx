import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Wind } from "lucide-react";
import { api } from "../lib/api";
import { useMyLocation } from "../lib/location";
import { compass, round, useWeather, weatherLook } from "../lib/weather";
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

export function WeatherNow({ focus, className = "" }: { focus: Spot | null; className?: string }) {
  const spot = useHomeSpot(focus);
  const w = useWeather(spot?.lat, spot?.lon);
  if (!spot || !w) return null;
  const look = weatherLook(w.current.code, w.current.day);
  const body = (
    <>
      <span className="flex items-center gap-2.5">
        <look.Icon size={26} style={{ color: look.c }} />
        <span>
          <span className="block font-mono text-[10px] uppercase tracking-[0.2em] text-[#7DD3FC]">weather at {spot.name}</span>
          <span data-testid="home-weather-now" className="block text-sm font-semibold">{round(w.current.temp)}° {look.label} <span className="font-mono text-[11px] font-normal text-[#C9DCEC]"><Wind size={11} className="inline" /> {round(w.current.wind)} km/h {compass(w.current.wind_dir)}</span></span>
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
