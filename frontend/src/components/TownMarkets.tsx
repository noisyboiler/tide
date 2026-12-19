import { useEffect, useState } from "react";
import { CalendarDays, Loader2 } from "lucide-react";
import { api } from "../lib/api";

interface Market { town: string; name: string; kind: string; date: string; time?: string | null; where?: string | null; url: string }

const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

export function TownMarkets({ slug }: { slug: string }) {
  const [d, setD] = useState<{ status: string; items: Market[] } | null>(null);
  useEffect(() => {
    let stop = false, tries = 0;
    const load = () => api<{ status: string; items: Market[] }>(`/beach-pages/${slug}/markets`).then((r) => {
      if (stop) return;
      setD(r);
      if (r.status === "searching" && tries++ < 20) setTimeout(load, 8000);
    }).catch(() => {});
    setD(null); load();
    return () => { stop = true; };
  }, [slug]);
  if (!d || (d.status !== "searching" && !d.items.length)) return null;
  return (
    <div data-testid="town-markets" className="mt-5 rounded-2xl border border-[#F472B6]/30 bg-[#070F18]/60 p-4">
      <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.25em] text-[#F9A8D4]"><CalendarDays size={12} /> markets and festivals this week</p>
      {d.status === "searching" && !d.items.length ? <p data-testid="town-markets-searching" className="mt-2 flex items-center gap-2 font-mono text-[11px] text-[#8BA2B9]"><Loader2 size={12} className="animate-spin" /> checking local websites…</p> : (
        <ul className="mt-3 space-y-2">
          {d.items.map((m, i) => (
            <li key={`${m.name}${m.date}`} className="flex items-baseline gap-3 text-sm">
              <span className="w-24 shrink-0 font-mono text-[11px] text-[#F9A8D4]">{day(m.date)}</span>
              <span className="min-w-0">
                <a href={m.url} target="_blank" rel="noreferrer" data-testid={`town-market-${i}`} className="font-semibold hover:text-[#FBCFE8]">{m.name}</a>
                <span className="block font-mono text-[10px] text-[#8BA2B9]">{m.kind} · {m.town}{m.where ? ` · ${m.where}` : ""}{m.time ? ` · ${m.time}` : ""}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-[10px] text-[#577390]">found on local websites by AI. dates can change, check the link before you go</p>
    </div>
  );
}
