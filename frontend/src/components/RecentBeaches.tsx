import { useState } from "react";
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
  if (!items.length) return null;
  return (
    <section data-testid="recent-beaches" className={className}>
      <h2 className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#7DD3FC]"><History size={12} /> your recent beaches</h2>
      <div className="mt-2 flex flex-wrap gap-2">{items.map((b, i) => (
        <Link key={b.slug} to={`/beach/${b.slug}`} data-testid={`recent-beach-${i}`} title={b.area}
          className="max-w-[16rem] truncate rounded-full border border-[#1E3A57] bg-[#0B1724]/80 px-3 py-1.5 text-sm text-[#E6F0F8] backdrop-blur-md transition-colors hover:border-[#38BDF8] hover:text-[#7DD3FC]">
          {b.name}<span className="ml-1.5 text-[11px] text-[#8BA2B9]">{b.area.split(",").pop()?.trim()}</span>
        </Link>))}
      </div>
    </section>
  );
}
