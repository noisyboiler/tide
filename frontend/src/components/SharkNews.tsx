import { useEffect, useState } from "react";
import { ExternalLink, Newspaper } from "lucide-react";
import { api } from "../lib/api";
import { track } from "../lib/track";

interface Story { title: string; url: string; source?: string | null; date?: string | null; image?: string | null }

const day = (d?: string | null) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "");

export function SharkNews({ className = "" }: { className?: string }) {
  const [items, setItems] = useState<Story[] | null>(null);
  useEffect(() => { api<{ items: Story[] }>("/shark-news").then((r) => setItems(r.items)).catch(() => setItems([])); }, []);
  if (!items?.length) return null;
  return (
    <section data-testid="shark-news" className={`${className} max-w-2xl rounded-3xl border border-[#1E3A57]/70 bg-[#070F18]/60 p-4 backdrop-blur-md`}>
      <h2 className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.25em] text-[#FCA5A5]"><Newspaper size={12} /> shark attack news</h2>
      <ul className="mt-2 divide-y divide-[#1E3A57]/60">
        {items.slice(0, 5).map((s, i) => (
          <li key={s.url}>
            <a href={s.url} target="_blank" rel="noreferrer" data-testid={`shark-news-${i}`} onClick={() => track("shark_news_click", { source: s.source || "" })}
              className="group flex items-start gap-3 py-2">
              <span className="w-12 shrink-0 pt-0.5 font-mono text-[10px] text-[#8BA2B9]">{day(s.date)}</span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-sm text-[#F0F9FF] group-hover:text-[#FECACA]">{s.title}</span>
                <span className="flex items-center gap-1 font-mono text-[10px] text-[#577390]">{s.source} <ExternalLink size={9} /></span>
              </span>
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-1 text-[9px] text-[#577390]">headlines from the last 30 days via GDELT. shark bites are very rare: follow lifeguards and local flags</p>
    </section>
  );
}
