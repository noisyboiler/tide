import { useEffect, useState } from "react";
import { ArrowDown, CalendarCheck, Waves } from "lucide-react";
import { api } from "../lib/api";
import { round, weatherLook } from "../lib/weather";
import { PlannerNearby } from "./PlannerNearby";

interface PlanDay { date: string; label: string; score: number; weather: { code: number; max: number; rain: number | null; wind: number }; weather_score: number;
  swim_score: number | null; wave_height: number | null; water_temp: number | null; daylight_lows: string[] }

const colour = (s: number) => (s >= 70 ? "#34D399" : s >= 50 ? "#FBBF24" : s >= 30 ? "#FB923C" : "#FF6B6B");
const longDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" });

function why(d: PlanDay) {
  const l = weatherLook(d.weather.code);
  return [`${l.label}, ${round(d.weather.max)}°, ${round(d.weather.rain)}% rain, wind ${round(d.weather.wind)} km/h`,
    d.wave_height != null ? `waves ${d.wave_height.toFixed(1)} m${d.water_temp != null ? ` · sea ${Math.round(d.water_temp)}°C` : ""}` : null,
    d.daylight_lows.length ? `low tide ${d.daylight_lows.join(" & ")} in daylight` : "no low tide in daylight"].filter(Boolean) as string[];
}

export function BeachPlanner({ slug, name }: { slug: string; name: string }) {
  const [p, setP] = useState<{ days: PlanDay[]; best: string | null } | null | undefined>(undefined);
  useEffect(() => { setP(undefined); api<{ days: PlanDay[]; best: string | null }>(`/beach-pages/${slug}/planner`).then(setP).catch(() => setP(null)); }, [slug]);
  if (!p?.days.length) return null;
  const best = p.days.find((d) => d.date === p.best) || p.days[0];
  const look = weatherLook(best.weather.code);
  return (
    <section data-testid="beach-planner" className="mt-10 rounded-3xl border border-[#1E3A57] bg-[#0B1724]/80 p-5">
      <h2 className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em] text-[#6EE7B7]"><CalendarCheck size={13} /> best beach day this week</h2>
      <div className="mt-4 flex flex-wrap items-center gap-5">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-4 font-display text-2xl font-bold" style={{ borderColor: colour(best.score) }} data-testid="beach-planner-best-score">{best.score}</span>
        <div className="min-w-0">
          <p data-testid="beach-planner-best-day" className="flex items-center gap-2 font-display text-xl font-semibold"><look.Icon size={20} style={{ color: look.c }} /> {longDay(best.date)}</p>
          <ul className="mt-1 space-y-0.5 text-xs text-[#C9DCEC]">{why(best).map((r) => <li key={r}>{r}</li>)}</ul>
        </div>
      </div>
      <div data-testid="beach-planner-days" className="mt-5 grid grid-cols-7 gap-1.5">
        {p.days.map((d, i) => {
          const l = weatherLook(d.weather.code);
          return (
            <div key={d.date} data-testid={`beach-planner-day-${i}`} title={why(d).join(" · ")}
              className={`flex flex-col items-center gap-1 rounded-xl py-2 text-center ${d.date === best.date ? "bg-[#34D399]/10 ring-1 ring-[#34D399]/60" : ""}`}>
              <span className="font-mono text-[10px] uppercase text-[#8BA2B9]">{d.label}</span>
              <l.Icon size={15} style={{ color: l.c }} />
              <span className="font-display text-base font-bold" style={{ color: colour(d.score) }}>{d.score}</span>
              <span className="flex h-3 items-center gap-0.5 font-mono text-[9px] text-[#7DD3FC]">
                {d.wave_height != null && <><Waves size={9} />{d.wave_height.toFixed(1)}</>}
              </span>
              <span className="flex h-3 items-center font-mono text-[9px] text-[#6EE7B7]">{d.daylight_lows.length ? <><ArrowDown size={9} />{d.daylight_lows[0]}</> : ""}</span>
            </div>
          );
        })}
      </div>
      <PlannerNearby slug={slug} name={name} score={best.score} />
      <p className="mt-3 text-[10px] text-[#577390]">mixes the weather, waves, sea temperature and whether low tide falls in daylight. a forecast, not a safety check</p>
    </section>
  );
}
