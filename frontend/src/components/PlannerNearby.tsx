import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Loader2, MapPin } from "lucide-react";
import { api } from "../lib/api";
import { round, weatherLook } from "../lib/weather";

interface Pick { slug: string; name: string; km: number; date: string; label: string; score: number; weather: { code: number; max: number; rain: number | null };
  wave_height: number | null; daylight_lows: string[] }

const colour = (s: number) => (s >= 70 ? "#34D399" : s >= 50 ? "#FBBF24" : s >= 30 ? "#FB923C" : "#FF6B6B");
const shortDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

export function PlannerNearby({ slug, name, score }: { slug: string; name: string; score: number }) {
  const [items, setItems] = useState<Pick[] | null | undefined>(undefined);
  useEffect(() => { setItems(undefined); api<{ items: Pick[] }>(`/beach-pages/${slug}/planner-nearby`).then((r) => setItems(r.items)).catch(() => setItems(null)); }, [slug]);
  if (items === null || items?.length === 0) return null;
  const top = items?.[0];
  return (
    <div data-testid="planner-nearby" className="mt-6 border-t border-[#1E3A57] pt-5">
      <h3 className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-[#6EE7B7]"><MapPin size={12} /> best beach day nearby</h3>
      {items === undefined ? <p className="mt-3 flex items-center gap-2 text-xs text-[#8BA2B9]"><Loader2 size={12} className="animate-spin" /> comparing nearby beaches…</p> : (
        <>
          <p data-testid="planner-nearby-verdict" className="mt-2 text-sm text-[#C9DCEC]">
            {top && top.score > score
              ? <><Link to={`/beach/${top.slug}`} className="font-semibold text-[#F0F9FF] hover:underline">{top.name}</Link> looks better this week: {shortDay(top.date)}, {top.score} against {score} here · {top.km} km away</>
              : <>{name} has the best day around this week. nearby beaches score {top?.score} at best</>}
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            {items.slice(0, 3).map((p, i) => {
              const l = weatherLook(p.weather.code);
              return (
                <Link key={p.slug} to={`/beach/${p.slug}`} data-testid={`planner-nearby-${i}`} className="group flex items-center gap-3 rounded-2xl border border-[#1E3A57] bg-[#070F18]/60 p-3 transition-colors hover:border-[#34D399]">
                  <span className="font-display text-xl font-bold" style={{ color: colour(p.score) }}>{p.score}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold group-hover:text-[#A7F3D0]">{p.name}</span>
                    <span className="flex items-center gap-1 font-mono text-[10px] text-[#8BA2B9]"><l.Icon size={11} style={{ color: l.c }} /> {shortDay(p.date)} · {round(p.weather.max)}°{p.wave_height != null ? ` · ${p.wave_height.toFixed(1)} m` : ""} · {p.km} km</span>
                  </span>
                  <ArrowRight size={14} className="shrink-0 text-[#577390] group-hover:text-[#34D399]" />
                </Link>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
