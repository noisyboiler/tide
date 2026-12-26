import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Biohazard } from "lucide-react";
import { api } from "../lib/api";

interface Rated { name: string; beach: string | null; country: string; year: number | null; poor_years: number; advice: string | null; spilling: number; source: string; url: string | null; slug: string | null }
interface Spilled { slug: string; name: string; area: string; spills: number; overflows: number }
interface League { items: (Rated | Spilled)[]; year?: number; since?: string; km?: number; total_poor?: number; pending?: boolean }

function RatedRow({ r, i }: { r: Rated; i: number }) {
  const label = <><span className="text-sm font-semibold group-hover:text-[#FCA5A5]">{r.beach || r.name}</span> <span className="text-xs text-[#8BA2B9]">· {r.country}</span></>;
  return (
    <li className="flex items-baseline gap-3 py-1">
      <span className="w-5 shrink-0 font-mono text-xs text-[#F87171]">{i + 1}</span>
      <span className="min-w-0 flex-1">
        {r.slug ? <Link to={`/beach/${r.slug}`} data-testid={`water-league-row-${i}`} className="group hover:underline">{label}</Link> : <span data-testid={`water-league-row-${i}`}>{label}</span>}
        <span className="block font-mono text-[10px] text-[#8BA2B9]">{r.beach && r.beach.toLowerCase() !== r.name.toLowerCase() ? `${r.name} · ` : ""}rated poor{r.year ? ` ${r.year}` : ""}{r.poor_years > 1 ? ` · poor ${r.poor_years} years running` : ""}{r.advice ? ` · ${r.advice}` : ""}{r.spilling ? " · sewage spilling nearby now" : ""}</span>
      </span>
    </li>
  );
}

function SpillRow({ r, i, top }: { r: Spilled; i: number; top: number }) {
  return (
    <li className="py-1">
      <Link to={`/beach/${r.slug}`} data-testid={`water-league-row-${i}`} className="group flex items-baseline gap-3">
        <span className="w-5 shrink-0 font-mono text-xs text-[#F87171]">{i + 1}</span>
        <span className="min-w-0 flex-1 text-sm group-hover:text-[#FCA5A5]">{r.name} <span className="text-xs text-[#8BA2B9]">· {r.area.split(",")[0]}</span>
          <span className="mt-0.5 block h-1 rounded-full bg-[#F87171]/70" style={{ width: `${Math.max(6, (r.spills / top) * 100)}%` }} /></span>
        <span className="font-mono text-xs text-[#FCA5A5]">{r.spills}</span>
      </Link>
    </li>
  );
}

export function WaterLeague({ className = "" }: { className?: string }) {
  const [kind, setKind] = useState<"ratings" | "spills">("spills");
  const [data, setData] = useState<Record<string, League>>({});
  const [all, setAll] = useState(false);
  useEffect(() => { if (!data[kind]) api<League>(`/water-league?kind=${kind}`).then((d) => setData((p) => ({ ...p, [kind]: d }))).catch(() => {}); }, [kind, data]);
  const d = data[kind];
  const tab = (k: typeof kind, label: string) => (
    <button data-testid={`water-league-tab-${k}`} onClick={() => setKind(k)}
      className={`rounded-full px-3 py-1 font-mono text-[11px] transition-colors ${kind === k ? "bg-[#F87171] text-[#070F18]" : "border border-[#1E3A57] text-[#C9DCEC] hover:bg-[#102235]"}`}>{label}</button>
  );
  return (
    <section data-testid="water-league" className={`${className} rounded-3xl border border-[#F87171]/25 bg-[#070F18]/60 p-4 backdrop-blur-md`}>
      <h2 className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#FCA5A5]"><Biohazard size={12} /> {kind === "spills" ? "worst spill league · UK beaches" : "most polluted water"}</h2>
      <div className="mt-2 flex flex-wrap gap-1.5">{tab("spills", `most sewage spills ${new Date().getFullYear()}`)}{tab("ratings", "worst official ratings")}</div>
      {!d ? <p className="mt-3 text-xs text-[#8BA2B9]">loading…</p> : !d.items.length ? <p data-testid="water-league-empty" className="mt-3 text-xs text-[#8BA2B9]">{d.pending ? "sewage spill counts are still being gathered, check back soon" : "no data right now"}</p> : (
        <ol className="mt-3">{kind === "ratings"
          ? (d.items as Rated[]).slice(0, all ? 20 : 10).map((r, i) => <RatedRow key={`${r.name}${i}`} r={r} i={i} />)
          : (d.items as Spilled[]).slice(0, all ? 20 : 10).map((r, i) => <SpillRow key={r.slug} r={r} i={i} top={(d.items[0] as Spilled).spills} />)}</ol>
      )}
      {d && d.items.length > 10 && <button data-testid="water-league-toggle" onClick={() => setAll(!all)} className="mt-1 font-mono text-[11px] text-[#FCA5A5] hover:underline">{all ? "show top 10" : `show all ${d.items.length}`}</button>}
      <p className="mt-2 text-[10px] text-[#577390]">{kind === "ratings"
        ? `official bathing water ratings from the European Environment Agency, Environment Agency, Natural Resources Wales, SEPA, DAERA and EPA Ireland${d?.total_poor ? `, ${d.total_poor} waters rated poor` : ""}`
        : `spills from storm overflows within ${d?.km || 3} km of UK beaches, from live water company data. counts each overflow's latest spills since Tide began tracking${d?.since ? ` on ${d.since}` : ""}`}</p>
    </section>
  );
}
