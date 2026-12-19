import { useEffect, useState } from "react";
import { Waves } from "lucide-react";
import { api } from "../lib/api";
import { Ev, EventCard } from "./EventCard";

interface Day { date: string; label: string; beaches: { slug: string; wave_height: number; rating: string }[] }

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export function weekendDates() {
  const out: string[] = [];
  for (let i = 0; i < 7 && out.length < 2; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    if (d.getDay() === 6 || d.getDay() === 0) out.push(iso(d));
    else if (out.length) break;
  }
  return out;
}

export function WeekendEvents({ slug, name, items, tz }: { slug: string; name: string; items: Ev[]; tz?: string | null }) {
  const [days, setDays] = useState<Day[] | null>(null);
  useEffect(() => { api<{ days: Day[] }>(`/weekend?slugs=${slug}`).then((r) => setDays(r.days)).catch(() => setDays([])); }, [slug]);
  return (
    <div data-testid="weekend-events" className="mt-4 space-y-5">
      {weekendDates().map((d) => {
        const sea = days?.find((x) => x.date === d)?.beaches[0];
        const on = items.filter((e) => e.date <= d && (e.end_date || e.date) >= d);
        return (
          <div key={d} data-testid={`weekend-day-${d}`}>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h3 className="font-display text-base font-semibold">{new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" })}</h3>
              <span data-testid={`weekend-sea-${d}`} className="flex items-center gap-1 font-mono text-[11px] text-[#7DD3FC]">
                <Waves size={12} /> {days === null ? "checking the sea…" : sea ? `${sea.rating} · waves ${sea.wave_height.toFixed(1)} m at ${name}` : "no sea forecast yet"}
              </span>
            </div>
            {on.length ? (
              <div className="mt-2 grid gap-3 sm:grid-cols-2">{on.map((e) => <EventCard key={`${e.name}-${e.date}`} e={{ ...e, tides: e.tides_by_date?.[d] ?? (d === e.date ? e.tides : null) }} i={items.indexOf(e)} where={name} tz={tz} />)}</div>
            ) : <p className="mt-1 text-sm text-[#8BA2B9]">nothing listed on local websites</p>}
          </div>
        );
      })}
    </div>
  );
}
