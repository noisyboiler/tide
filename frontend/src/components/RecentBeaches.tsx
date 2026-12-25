import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { Link } from "react-router-dom";
import { History } from "lucide-react";

interface Recent { slug: string; name: string; area: string }
const KEY = "tide-recent";
const read = (): Recent[] => { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; } };

export function rememberBeach(b: Recent) {
  localStorage.setItem(KEY, JSON.stringify([{ slug: b.slug, name: b.name, area: b.area }, ...read().filter((x) => x.slug !== b.slug)].slice(0, 5)));
}

export function RecentBeaches({ className = "" }: { className?: string }) {
  const [items] = useState(read);
  const [cond, setCond] = useState<Record<string, { water_temp: number | null; score: number | null; lake?: boolean }>>({});
  useEffect(() => {
    if (items.length) api<{ items: typeof cond }>(`/recent-conditions?slugs=${items.map((b) => b.slug).join(",")}`).then((r) => setCond(r.items || {})).catch(() => {});
  }, [items]);
  if (!items.length) return null;
  return (
    <section data-testid="recent-beaches" className={className}>
      <h2 className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#7DD3FC]"><History size={12} /> your recent beaches</h2>
      <div className="mt-2 flex flex-wrap gap-2">{items.map((b, i) => (
        <Link key={b.slug} to={`/beach/${b.slug}`} data-testid={`recent-beach-${i}`} title={b.area}
          className="flex max-w-full items-center rounded-full border border-[#1E3A57] bg-[#0B1724]/80 px-3 py-1.5 text-sm text-[#E6F0F8] backdrop-blur-md transition-colors hover:border-[#38BDF8] hover:text-[#7DD3FC]">
          <span className="max-w-[13rem] truncate">{b.name}</span><span className="ml-1.5 shrink-0 text-[11px] text-[#8BA2B9]">{b.area.split(",").pop()?.trim()}</span>
          {cond[b.slug]?.water_temp != null && <span data-testid={`recent-beach-${i}-temp`} className="ml-2 shrink-0 font-mono text-[11px] text-[#7DD3FC]">{cond[b.slug].water_temp}°</span>}
          {cond[b.slug]?.score != null && <span data-testid={`recent-beach-${i}-swim`} title="swim rating today, out of 100"
            className={`ml-1.5 shrink-0 rounded-full px-1.5 font-mono text-[10px] ${cond[b.slug].score! >= 70 ? "bg-[#4ADE80]/15 text-[#86EFAC]" : cond[b.slug].score! >= 40 ? "bg-[#FBBF24]/15 text-[#FCD34D]" : "bg-[#F87171]/15 text-[#FCA5A5]"}`}>swim {cond[b.slug].score}</span>}
        </Link>))}
      </div>
    </section>
  );
}
