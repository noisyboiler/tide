import { useEffect, useState } from "react";
import { ExternalLink, Newspaper, Waves } from "lucide-react";
import { api } from "../lib/api";
import { track } from "../lib/track";

interface Story { title: string; url: string; source?: string | null; date?: string | null; place?: string | null }

const TOPICS = {
  shark: { path: "/shark-news", title: "shark attack news", Icon: Newspaper, c: "#FCA5A5", hover: "group-hover:text-[#FECACA]",
    note: "reports from the last 30 days, found by searching news sites. shark bites are very rare: follow lifeguards and local flags" },
  surf: { path: "/surf-news", title: "surfing news", Icon: Waves, c: "#7DD3FC", hover: "group-hover:text-[#BAE6FD]",
    note: "the last two weeks in surfing, found by searching surf and news sites" },
};
const day = (d?: string | null) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "");

export function NewsBox({ topic, className = "" }: { topic: keyof typeof TOPICS; className?: string }) {
  const t = TOPICS[topic];
  const [items, setItems] = useState<Story[] | null>(null);
  const [stale, setStale] = useState<string | null>(null);
  useEffect(() => {
    const load = (retry: boolean): Promise<unknown> => api<{ items: Story[]; stale?: boolean; updated_at?: string | null }>(t.path)
      .then((r) => { setItems(r.items); setStale(r.stale && r.updated_at ? new Date(r.updated_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : null); })
      .catch(() => (retry ? setTimeout(() => load(false), 4000) : setItems([])));
    load(true);
  }, [t.path]);
  if (!items?.length) return null;
  return (
    <section data-testid={`${topic}-news`} className={`${className} max-w-2xl rounded-3xl border border-[#1E3A57]/70 bg-[#070F18]/60 p-4 backdrop-blur-md`}>
      <h2 className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.25em]" style={{ color: t.c }}><t.Icon size={12} /> {t.title}</h2>
      <ul className="mt-2 divide-y divide-[#1E3A57]/60">
        {items.slice(0, 5).map((s, i) => (
          <li key={s.url}>
            <a href={s.url} target="_blank" rel="noreferrer" data-testid={`${topic}-news-${i}`} onClick={() => track("news_click", { topic, source: s.source || "" })}
              className="group flex items-start gap-3 py-2">
              <span className="w-12 shrink-0 pt-0.5 font-mono text-[10px] text-[#8BA2B9]">{day(s.date)}</span>
              <span className="min-w-0 flex-1">
                <span className={`line-clamp-2 text-sm text-[#F0F9FF] ${t.hover}`}>{s.title}</span>
                <span className="flex items-center gap-1 truncate font-mono text-[10px] text-[#577390]">{[s.source, topic === "shark" ? s.place : null].filter(Boolean).join(" · ")} <ExternalLink size={9} className="shrink-0" /></span>
              </span>
            </a>
          </li>
        ))}
      </ul>
      {stale && <p data-testid={`${topic}-news-stale`} className="mt-1 font-mono text-[10px] text-[#FCD34D]">new stories can't be fetched right now · showing the last ones found on {stale}</p>}
      <p className="mt-1 text-[9px] text-[#577390]">{t.note}</p>
    </section>
  );
}
