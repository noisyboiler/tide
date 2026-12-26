import { useEffect, useState } from "react";
import { Trophy, Waves } from "lucide-react";
import { Area, CartesianGrid, ReferenceArea, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../lib/api";

interface P { t: string; wind: number; gusts: number; wind_dir: number; wave: number | null; period: number | null; wave_dir: number | null }
interface D { points: P[]; has_waves: boolean; saved_at?: string; surf_days?: Record<string, { surf: number; avg: number }>; best_surf?: string | null }
const SURF = ["", "flat", "small", "fun", "good", "great"];
const DIRS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const dir = (d: number | null) => (d == null ? "" : DIRS[Math.round(d / 45) % 8]);
const dayName = (t: string) => new Date(t.slice(0, 10) + "T12:00").toLocaleDateString("en-GB", { weekday: "short" });

function Tip({ active, payload }: { active?: boolean; payload?: { payload: P }[] }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-xl border border-[#1E3A57] bg-[#070F18]/95 px-3 py-2 font-mono text-[11px] text-[#C9DCEC]">
      <p className="text-white">{dayName(p.t)} {p.t.slice(11, 16)}</p>
      {p.wave != null && <p className="text-[#38BDF8]">waves {p.wave.toFixed(1)} m{p.period ? ` · ${Math.round(p.period)}s` : ""} from {dir(p.wave_dir)}</p>}
      <p className="text-[#FBBF24]">wind {Math.round(p.wind)} km/h from {dir(p.wind_dir)}, gusts {Math.round(p.gusts)}</p>
    </div>
  );
}

function Days({ pts, waves, best, rated }: { pts: P[]; waves: boolean; best?: string | null; rated?: D["surf_days"] }) {
  const days = Array.from(new Set(pts.map((p) => p.t.slice(0, 10))));
  return (
    <ul className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-7">{days.map((d) => {
      const ps = pts.filter((p) => p.t.startsWith(d) && +p.t.slice(11, 13) >= 6 && +p.t.slice(11, 13) <= 18);
      const top = ps.reduce<P | null>((a, p) => (p.wave != null && (!a || (p.wave ?? 0) > (a.wave ?? 0)) ? p : a), null);
      const wind = Math.max(...ps.map((p) => p.wind));
      return (
        <li key={d} data-testid={`swell-day-${d}`} className={`relative rounded-2xl px-2.5 py-2 text-center ${d === best ? "bg-[#22D3EE]/15 ring-1 ring-[#22D3EE]" : "bg-[#070F18]/70"}`}>
          {d === best && <span data-testid="swell-best-day-badge" className="absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#22D3EE] px-2 font-mono text-[9px] font-bold uppercase text-[#070F18]">best surf</span>}
          <p className="font-mono text-[10px] uppercase tracking-widest text-[#8BA2B9]">{dayName(d)}</p>
          {waves && top?.wave != null && <p className="mt-1 text-sm text-[#7DD3FC]">{top.wave.toFixed(1)} m<span className="text-[10px] text-[#8BA2B9]">{top.period ? ` ${Math.round(top.period)}s` : ""}</span></p>}
          {ps.length > 0 && <p className="font-mono text-[10px] text-[#FBBF24]">{Math.round(wind)} km/h</p>}
          {rated?.[d] && <p className="font-mono text-[10px] text-[#A5F3FC]">{SURF[rated[d].surf]}</p>}
        </li>);
    })}</ul>
  );
}

export function SwellWeek({ slug }: { slug: string }) {
  const [d, setD] = useState<D | null>(null);
  useEffect(() => { setD(null); api<D>(`/beach-pages/${slug}/swell-week`).then(setD).catch(() => {}); }, [slug]);
  if (!d?.points.length) return null;
  const ticks = d.points.filter((p) => p.t.endsWith("12:00")).map((p) => p.t);
  return (
    <section data-testid="beach-swell-week" className="mt-10 rounded-3xl border border-[#1E3A57] bg-[#0B1724]/80 p-5 backdrop-blur-xl">
      <h2 className="flex items-center gap-2 font-display text-lg font-semibold"><Waves size={16} className="text-[#38BDF8]" /> {d.has_waves ? "swell and wind" : "wind"}: next 7 days</h2>
      <p className="mt-1 font-mono text-[11px] text-[#8BA2B9]">{d.has_waves ? <><span className="text-[#38BDF8]">waves (m)</span> · </> : null}<span className="text-[#FBBF24]">wind</span> and <span className="text-[#F59E0B]/70">gusts (km/h)</span>, every 3 hours{d.saved_at ? " · saved earlier" : ""}</p>
      {d.best_surf && d.surf_days && <p data-testid="swell-best-day" className="mt-3 flex items-center gap-2 text-sm text-[#A5F3FC]"><Trophy size={14} /> best day to surf this week: <b className="text-white">{new Date(d.best_surf + "T12:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" })}</b> ({SURF[d.surf_days[d.best_surf].surf]})</p>}
      {d.has_waves && !d.best_surf && <p data-testid="swell-best-day" className="mt-3 text-sm text-[#8BA2B9]">no good surfing days in the forecast this week</p>}
      <div data-testid="swell-week-chart" className="mt-4 h-56 w-full">
        <ResponsiveContainer>
          <ComposedChart data={d.points} margin={{ top: 5, right: 0, left: -18, bottom: 0 }}>
            <CartesianGrid stroke="#1E3A57" strokeDasharray="3 6" vertical={false} />
            <XAxis dataKey="t" ticks={ticks} tickFormatter={dayName} tick={{ fill: "#8BA2B9", fontSize: 11 }} axisLine={false} tickLine={false} />
            {d.has_waves && <YAxis yAxisId="w" tick={{ fill: "#38BDF8", fontSize: 10 }} axisLine={false} tickLine={false} width={40} />}
            <YAxis yAxisId="k" orientation="right" tick={{ fill: "#FBBF24", fontSize: 10 }} axisLine={false} tickLine={false} width={34} />
            <Tooltip content={<Tip />} />
            {d.best_surf && d.has_waves && <ReferenceArea yAxisId="w" x1={`${d.best_surf}T06:00`} x2={`${d.best_surf}T18:00`} fill="#22D3EE" fillOpacity={0.12} stroke="#22D3EE" strokeOpacity={0.4} />}
            {d.has_waves && <Area yAxisId="w" dataKey="wave" type="monotone" stroke="#38BDF8" fill="#38BDF8" fillOpacity={0.25} strokeWidth={2} connectNulls />}
            <Line yAxisId="k" dataKey="wind" type="monotone" stroke="#FBBF24" dot={false} strokeWidth={2} />
            <Line yAxisId="k" dataKey="gusts" type="monotone" stroke="#F59E0B" strokeOpacity={0.5} strokeDasharray="4 4" dot={false} strokeWidth={1.5} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <Days pts={d.points} waves={d.has_waves} best={d.best_surf} rated={d.surf_days} />
      <p className="mt-3 text-[10px] text-[#577390]">daily figures are the daytime peak (6am to 6pm); the best surf day is rated from wave size, interval and wind. forecast: Open-Meteo marine and weather models, not a safety check</p>
    </section>
  );
}
