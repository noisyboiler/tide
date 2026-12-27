import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Wind } from "lucide-react";
import { api } from "../lib/api";

interface Row { slug: string; name: string; area: string; wind: number; gusts: number; wave: number | null; period: number | null }

export function WatersportsLeague({ className = "" }: { className?: string }) {
  const [d, setD] = useState<{ surfing: Row[]; kitesurfing: Row[]; beginner: Row[] } | null>(null);
  const [tab, setTab] = useState<"surfing" | "beginner" | "kitesurfing">("surfing");
  useEffect(() => { api<{ surfing: Row[]; kitesurfing: Row[]; beginner?: Row[] }>("/watersports-league").then((r) => setD({ ...r, beginner: r.beginner || [] })).catch(() => {}); }, []);
  if (!d || (!d.surfing.length && !d.kitesurfing.length)) return null;
  const rows = d[tab];
  return (
    <section data-testid="watersports-league" className={`${className} rounded-3xl border border-[#22D3EE]/40 bg-[#06161A]/60 p-4 backdrop-blur-md`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#67E8F9]"><Wind size={12} /> best watersports right now</h2>
        <div className="flex overflow-hidden rounded-full border border-[#1E3A57] font-mono text-[10px]">{(["surfing", "beginner", "kitesurfing"] as const).map((t) => (
          <button key={t} data-testid={`watersports-tab-${t}`} aria-pressed={tab === t} onClick={() => setTab(t)} className={`px-2.5 py-1 ${tab === t ? "bg-[#22D3EE] text-[#070F18]" : "text-[#C9DCEC] hover:bg-white/10"}`}>{t}</button>))}
        </div>
      </div>
      {rows.length ? <ol className="mt-3 space-y-1">{rows.map((r, i) => (
        <li key={r.slug}><Link to={`/beach/${r.slug}`} data-testid={`watersports-row-${i}`} className="group flex items-baseline gap-3 py-0.5">
          <span className="w-5 shrink-0 font-mono text-[11px] text-[#67E8F9]">{i + 1}</span>
          <span className="min-w-0 flex-1"><span className="block truncate text-sm group-hover:text-[#67E8F9]">{r.name}</span>
            <span className="block truncate text-[11px] text-[#8BA2B9]">{r.area.split(",").slice(-2).join(",").trim()}</span></span>
          <span className="shrink-0 font-mono text-[11px] text-[#A5F3FC]">{tab === "kitesurfing" ? `${r.wind} km/h · gusts ${r.gusts}` : tab === "beginner" ? `${r.wave?.toFixed(1)} m · wind ${r.wind} km/h` : `${r.wave?.toFixed(1)} m · ${Math.round(r.period || 0)}s`}</span>
        </Link></li>))}</ol>
        : <p className="mt-3 text-sm text-[#8BA2B9]">{tab === "beginner" ? "no gentle beginner waves in daylight right now" : `no great ${tab} conditions in daylight right now`}</p>}
      <p className="mt-2 text-[10px] text-[#577390]">{tab === "beginner" ? "safe for beginners: small clean waves (0.3 to 1.2 m), light wind and no sewage warnings. take a lesson and stay between the flags. " : ""}beaches in daylight now, rated from the live wind and wave forecast. refreshed every 3 hours</p>
    </section>
  );
}
