import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, EyeOff } from "lucide-react";
import { api, mediaUrl } from "../lib/api";

interface Secret { slug: string; name: string; area: string; photo?: string | null; story?: string }

export function SecretBeaches({ className = "" }: { className?: string }) {
  const [items, setItems] = useState<Secret[]>([]);
  const [total, setTotal] = useState(0);
  const [all, setAll] = useState(false);
  useEffect(() => { api<{ items: Secret[]; total: number }>("/secret-beaches").then((r) => { setItems(r.items); setTotal(r.total); }).catch(() => {}); }, []);
  if (!items.length) return null;
  return (
    <section data-testid="secret-beaches" className={`${className} rounded-3xl border border-[#A78BFA]/25 bg-[#070F18]/60 p-4 backdrop-blur-md`}>
      <h2 className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.25em] text-[#C4B5FD]"><EyeOff size={12} /> hidden and secret beaches</h2>
      <p className="mt-1 text-xs text-[#8BA2B9]">{total} beaches around the world literally named secret, hidden or escondida. a new mix every day</p>
      <ul className="mt-3 grid gap-0.5 sm:grid-cols-2">
        {(all ? items : items.slice(0, 6)).map((s, i) => (
          <li key={s.slug}>
            <Link to={`/beach/${s.slug}`} data-testid={`secret-beach-${i}`} className="group flex items-start gap-3 rounded-xl p-1.5 transition-colors hover:bg-[#0B1724]">
              {s.photo ? <img src={mediaUrl(s.photo)} alt={s.name} loading="lazy" className="h-11 w-14 shrink-0 rounded-lg object-cover" /> : <span className="h-11 w-14 shrink-0 rounded-lg bg-gradient-to-b from-[#2E1065] to-[#155E75]" />}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold group-hover:text-[#C4B5FD]">{s.name}</span>
                <span className="block truncate font-mono text-[10px] text-[#8BA2B9]">{s.area.split(",").slice(-2).map((x) => x.trim()).join(", ")}</span>
                {s.story && <span data-testid={`secret-beach-story-${i}`} className="mt-0.5 line-clamp-2 block text-[11px] leading-snug text-[#C9DCEC]">{s.story}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap items-center gap-4">
      <Link to="/secret-beaches" data-testid="secret-beaches-map-link" className="font-mono text-[11px] text-[#C4B5FD] hover:text-white">see all {total} on a map →</Link>
      {items.length > 6 && (
        <button data-testid="secret-beaches-toggle" onClick={() => setAll((v) => !v)} className="flex items-center gap-1 font-mono text-[11px] text-[#C4B5FD] hover:text-white">
          <ChevronDown size={13} className={`transition-transform ${all ? "rotate-180" : ""}`} /> {all ? "show fewer" : `show ${items.length - 6} more`}
        </button>
      )}
      </div>
    </section>
  );
}
