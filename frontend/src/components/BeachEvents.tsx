import { useEffect, useRef, useState } from "react";
import { CalendarDays, Loader2, Search } from "lucide-react";
import { api } from "../lib/api";
import { track } from "../lib/track";
import { Ev, EventCard } from "./EventCard";
import { WeekendEvents } from "./WeekendEvents";

interface Res { status: "none" | "searching" | "ready" | "failed"; items: Ev[]; searched_at?: number | null; tz?: string | null }

export function BeachEvents({ slug, name, title, className = "mt-10", auto = false }: { slug: string; name: string; title?: string; className?: string; auto?: boolean }) {
  const [r, setR] = useState<Res | null>(null);
  const [view, setView] = useState<"all" | "weekend">("all");
  const cur = useRef(slug);
  cur.current = slug;
  const load = () => {
    const want = slug;
    return api<Res>(`/beach-pages/${want}/events`).then((d) => { if (cur.current === want) setR(d); return d; });
  };
  const find = () => {
    track("events_search", { beach_slug: slug, auto });
    setR((x) => ({ items: [], ...x, status: "searching" }));
    api<{ status: Res["status"] }>(`/beach-pages/${slug}/events/search`, { method: "POST" }).then(() => load()).catch(() => setR((x) => ({ items: [], ...x, status: "failed" })));
  };
  useEffect(() => { setR(null); load().then((d) => { if (auto && (d.status === "none" || d.status === "failed" || (d.status === "ready" && d.searched_at && Date.now() / 1000 - d.searched_at > 7 * 86400))) find(); }).catch(() => {}); }, [slug]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (r?.status !== "searching") return;
    const t = setInterval(() => load().catch(() => {}), 5000);
    return () => clearInterval(t);
  }, [r?.status, slug]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!r) return null;
  const has = r.status === "ready" && r.items.length > 0;
  return (
    <section data-testid="beach-events" className={className}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em] text-[#F472B6]"><CalendarDays size={13} /> {title || `beach events near ${name}`}</h2>
        {has && (
          <div role="radiogroup" aria-label="Which events" data-testid="events-view-toggle" className="flex rounded-full border border-[#1E3A57] p-0.5 font-mono text-[10px]">
            {([["all", "all upcoming"], ["weekend", "this weekend"]] as const).map(([v, l]) => (
              <button key={v} role="radio" aria-checked={view === v} data-testid={`events-view-${v}`} onClick={() => { setView(v); track("events_view", { view: v }); }}
                className={`rounded-full px-3 py-1 transition-colors ${view === v ? "bg-[#F472B6] text-[#070F18]" : "text-[#8BA2B9] hover:text-[#F0F9FF]"}`}>{l}</button>
            ))}
          </div>
        )}
      </div>
      {r.status === "none" && (
        <button data-testid="beach-events-find" onClick={find} className="mt-4 flex items-center gap-2 rounded-full border border-[#F472B6]/50 px-4 py-2 text-sm text-[#FBCFE8] transition-colors hover:bg-[#F472B6]/10">
          <Search size={14} /> find events on local websites
        </button>
      )}
      {r.status === "searching" && <p data-testid="beach-events-searching" className="mt-4 flex items-center gap-2 text-sm text-[#C9DCEC]"><Loader2 size={14} className="animate-spin" /> searching local websites for events on the beach… this takes about a minute</p>}
      {r.status === "failed" && (
        <p data-testid="beach-events-failed" className="mt-4 text-sm text-[#8BA2B9]">couldn't search for events just now ·{" "}
          <button data-testid="beach-events-retry" onClick={find} className="text-[#F9A8D4] underline-offset-2 hover:underline">try again</button>
        </p>
      )}
      {r.status === "ready" && r.items.length === 0 && <p data-testid="beach-events-empty" className="mt-4 text-sm text-[#8BA2B9]">no beach events found on local websites for the next two months</p>}
      {has && view === "all" && <div className="mt-4 grid gap-3 sm:grid-cols-2">{r.items.map((e, i) => <EventCard key={`${e.name}-${e.date}`} e={e} i={i} where={name} tz={r.tz} />)}</div>}
      {has && view === "weekend" && <WeekendEvents slug={slug} name={name} items={r.items} tz={r.tz} />}
      {r.status === "ready" && <p className="mt-3 text-[10px] text-[#577390]">found by searching local websites{r.searched_at ? ` ${Math.max(1, Math.round((Date.now() / 1000 - r.searched_at) / 3600))} h ago` : ""}. always check details with the organiser before you go</p>}
    </section>
  );
}
