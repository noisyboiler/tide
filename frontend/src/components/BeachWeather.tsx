import { SavedLabel } from "./SavedLabel";
import { CloudSun, Droplets, Wind } from "lucide-react";
import { compass, round, useWeather, Weather, weatherLook } from "../lib/weather";

const dayName = (d: string, i: number) => (i === 0 ? "today" : new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short" }));

function Now({ w }: { w: Weather }) {
  const c = w.current, look = weatherLook(c.code, c.day);
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <div className="flex items-center gap-3">
        <look.Icon size={38} style={{ color: look.c }} />
        <div>
          <p data-testid="weather-now-temp" className="font-display text-4xl font-bold leading-none">{round(c.temp)}°</p>
          <p className="mt-1 text-xs text-[#C9DCEC]">{look.label} · feels {round(c.feels)}°</p>
        </div>
      </div>
      <div className="space-y-1 font-mono text-[11px] text-[#C9DCEC]">
        <p data-testid="weather-now-wind" className="flex items-center gap-1.5"><Wind size={12} className="text-[#7DD3FC]" /> {round(c.wind)} km/h {compass(c.wind_dir)} · gusts {round(c.gusts)}</p>
        {w.days[0] && <p className="flex items-center gap-1.5"><Droplets size={12} className="text-[#38BDF8]" /> {round(w.days[0].rain)}% chance of rain today{w.days[0].uv != null ? ` · UV ${Math.round(w.days[0].uv)}` : ""}</p>}
      </div>
    </div>
  );
}

function Hours({ w }: { w: Weather }) {
  return (
    <div data-testid="weather-hours" className="no-scrollbar mt-5 flex max-w-full gap-1 overflow-x-auto pb-1">
      {w.hours.map((h, i) => {
        const look = weatherLook(h.code, h.day);
        return (
          <div key={`${h.time}-${i}`} className="flex w-12 shrink-0 flex-col items-center gap-1 rounded-xl py-2 text-center">
            <span className="font-mono text-[10px] text-[#8BA2B9]">{i === 0 ? "now" : h.time}</span>
            <look.Icon size={17} style={{ color: look.c }} aria-label={look.label} />
            <span className="text-xs font-semibold">{round(h.temp)}°</span>
            <span className="font-mono text-[9px] text-[#38BDF8]">{h.rain ? `${h.rain}%` : ""}</span>
          </div>
        );
      })}
    </div>
  );
}

function Days({ w }: { w: Weather }) {
  return (
    <div data-testid="weather-days" className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-7">
      {w.days.map((d, i) => {
        const look = weatherLook(d.code);
        return (
          <div key={d.date} data-testid={`weather-day-${i}`} title={look.label} className="flex flex-col items-center gap-1 rounded-2xl border border-[#1E3A57] bg-[#070F18]/60 px-2 py-3 text-center">
            <span className="font-mono text-[10px] uppercase text-[#8BA2B9]">{dayName(d.date, i)}</span>
            <look.Icon size={20} style={{ color: look.c }} />
            <span className="text-sm font-semibold">{round(d.max)}° <span className="font-normal text-[#8BA2B9]">{round(d.min)}°</span></span>
            <span className="font-mono text-[9px] text-[#38BDF8]">{round(d.rain)}% rain</span>
            <span className="font-mono text-[9px] text-[#8BA2B9]">wind {round(d.wind)}</span>
          </div>
        );
      })}
    </div>
  );
}

export function BeachWeather({ lat, lon, name }: { lat: number; lon: number; name: string }) {
  const w = useWeather(lat, lon);
  if (w === null) return <p data-testid="beach-weather-error" className="mt-10 text-sm text-[#8BA2B9]">the weather forecast is out of reach right now</p>;
  return (
    <section data-testid="beach-weather" className="mt-10 min-w-0 max-w-full overflow-hidden rounded-3xl border border-[#1E3A57] bg-[#0B1724]/80 p-5">
      <h2 className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em] text-[#7DD3FC]"><CloudSun size={13} /> weather at {name}<SavedLabel at={w?.saved_at} testId="beach-weather-saved" /></h2>
      {w === undefined ? <p className="mt-4 text-sm text-[#8BA2B9]">checking the sky…</p> : (
        <div className="mt-4"><Now w={w} /><Hours w={w} /><Days w={w} /></div>
      )}
      <p className="mt-3 font-mono text-[9px] text-[#577390]">forecast: Open-Meteo · wind in km/h</p>
    </section>
  );
}
