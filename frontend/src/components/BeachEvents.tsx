import { useEffect, useRef, useState } from "react";
import { CalendarDays, ExternalLink, Loader2, Search } from "lucide-react";
import { api } from "../lib/api";
import { track } from "../lib/track";

interface Ev { name: string; date: string; end_date?: string | null; time?: string | null; place?: string | null; kind?: string | null; url: string; source?: string | null }
interface Res { status: "none" | "searching" | "ready" | "failed"; items: Ev[]; searched_at?: number | null }

const fmt = (d?: string | null) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) : "");

export function BeachEvents({ slug, name, title, className = "mt-10" }: { slug: string; name: string; title?: string; className?: string }) {
  const [r, setR] = useState<Res | null>(null);
  const cur = useRef(slug);
  cur.current = slug;
  const load = () => {
    const want = slug;
    return api<Res>(`/beach-pages/${want}/events`).then((d) => { if (cur.current === want) setR(d); return d; });
  };
  useEffect(() => { setR(null); load().catch(() => {}); }, [slug]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (r?.status !== "searching") return;
    const t = setInterval(() => load().catch(() => {}), 5000);
    return () => clearInterval(t);
  }, [r?.status, slug]); // eslint-disable-line react-hooks/exhaustive-deps
  const find = () => {
    track("events_search", { beach_slug: slug });
    setR((x) => ({ items: [], ...x, status: "searching" }));
    api<{ status: Res["status"] }>(`/beach-pages/${slug}/events/search`, { method: "POST" }).then(() => load()).catch(() => setR((x) => ({ items: [], ...x, status: "failed" })));
  };
  if (!r) return null;
  return (
    <section data-testid="beach-events" className={className}>
      <h2 className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em] text-[#F472B6]"><CalendarDays size={13} /> {title || `upcoming events near ${name}`}</h2>
      {r.status === "none" && (
        <button data-testid="beach-events-find" onClick={find} className="mt-4 flex items-center gap-2 rounded-full border border-[#F472B6]/50 px-4 py-2 text-sm text-[#FBCFE8] transition-colors hover:bg-[#F472B6]/10">
          <Search size={14} /> find events on local websites
        </button>
      )}
      {r.status === "searching" && <p data-testid="beach-events-searching" className="mt-4 flex items-center gap-2 text-sm text-[#C9DCEC]"><Loader2 size={14} className="animate-spin" /> searching tourist boards, town sites and venues… this takes about a minute</p>}
      {r.status === "failed" && <p data-testid="beach-events-failed" className="mt-4 text-sm text-[#8BA2B9]">couldn't search for events right now · try again in a few minutes</p>}
      {r.status === "ready" && r.items.length === 0 && <p data-testid="beach-events-empty" className="mt-4 text-sm text-[#8BA2B9]">no upcoming events found on local websites for the next two months</p>}
      {r.status === "ready" && r.items.length > 0 && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {r.items.map((e, i) => (
            <a key={`${e.name}-${e.date}`} href={e.url} target="_blank" rel="noreferrer" data-testid={`beach-event-${i}`}
              className="group flex gap-3 rounded-2xl border border-[#1E3A57] bg-[#0B1724] p-3 transition-colors hover:border-[#F472B6]">
              <span className="flex w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-[#F472B6]/10 py-2 text-center">
                <span className="font-mono text-[10px] uppercase text-[#F9A8D4]">{fmt(e.date).split(" ")[0]}</span>
                <span className="font-display text-xl font-bold leading-none">{e.date.slice(8)}</span>
                <span className="font-mono text-[10px] text-[#F9A8D4]">{fmt(e.date).split(" ")[2]}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-sm font-semibold group-hover:text-[#FBCFE8]">{e.name}</span>
                <span className="mt-0.5 block truncate text-[11px] text-[#C9DCEC]">{[e.time, e.place].filter(Boolean).join(" · ")}{e.end_date && e.end_date !== e.date ? ` · until ${fmt(e.end_date)}` : ""}</span>
                <span className="mt-1 flex items-center gap-1 truncate font-mono text-[10px] text-[#577390]">from {e.source || new URL(e.url).hostname} <ExternalLink size={10} /></span>
              </span>
            </a>
          ))}
        </div>
      )}
      {r.status === "ready" && <p className="mt-3 text-[10px] text-[#577390]">found by searching local websites{r.searched_at ? ` ${Math.max(1, Math.round((Date.now() / 1000 - r.searched_at) / 3600))} h ago` : ""}. always check details with the organiser before you go</p>}
    </section>
  );
}
