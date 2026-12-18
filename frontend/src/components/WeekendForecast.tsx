import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays } from "lucide-react";
import { api } from "../lib/api";

interface Day { date: string; label: string; beaches: { slug: string; name: string; wave_height: number; rating: "calm" | "choppy" | "rough" }[] }

const DOT = { calm: "bg-[#34D399]", choppy: "bg-[#FBBF24]", rough: "bg-[#FF6B6B]" };

export function WeekendForecast({ slugs, place }: { slugs: string[]; place: string }) {
  const [days, setDays] = useState<Day[] | null>(null);
  const key = slugs.join(",");
  useEffect(() => {
    setDays(null);
    if (key) api<{ days: Day[] }>(`/weekend?slugs=${encodeURIComponent(key)}`).then((r) => setDays(r.days.filter((d) => d.beaches.length))).catch(() => setDays([]));
  }, [key]);
  if (!days?.length) return null;
  return (
    <section data-testid="weekend-forecast" className="tide-rise mt-4 rounded-2xl border border-[#1E3A57] bg-[#0B1724]/70 px-5 py-4">
      <h2 className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.25em] text-[#7DD3FC]"><CalendarDays size={12} /> calmest this weekend in {place}</h2>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        {days.map((d) => (
          <div key={d.date} data-testid={`weekend-${d.label.toLowerCase()}`}>
            <p className="font-display text-sm font-semibold">{d.label} <span className="font-mono text-[10px] font-normal text-[#577390]">{d.date.slice(8)}/{d.date.slice(5, 7)}</span></p>
            <ol className="mt-1.5 space-y-1">
              {d.beaches.map((b, i) => (
                <li key={b.slug}>
                  <Link to={`/beach/${b.slug}`} data-testid={`weekend-${d.label.toLowerCase()}-${b.slug}`} className="group flex items-center gap-2 text-sm hover:text-[#7DD3FC]">
                    <span className="w-3 font-mono text-[10px] text-[#577390]">{i + 1}</span>
                    <span className={`h-2 w-2 shrink-0 rounded-full ${DOT[b.rating]}`} />
                    <span className="truncate">{b.name}</span>
                    <span className="ml-auto shrink-0 font-mono text-[10px] text-[#8BA2B9]">{b.rating} · {b.wave_height.toFixed(1)} m</span>
                  </Link>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
      <p className="mt-3 font-mono text-[10px] text-[#577390]">average daytime wave height, 9am to 6pm · a forecast, not a safety check</p>
    </section>
  );
}
