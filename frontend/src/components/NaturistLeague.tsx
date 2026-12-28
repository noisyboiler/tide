import { RainbowBadge } from "./RainbowBadge";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";

interface Row { key: string; name: string; lat: number; lon: number; slug?: string; lgbtq?: string | null; rating: { quiet: number; respect: number; n: number } }
const TABS = [["overall", "overall"], ["quiet", "quietest"], ["respect", "most respectful"]] as const;

export function NaturistLeague() {
  const [sort, setSort] = useState<(typeof TABS)[number][0]>("overall");
  const [lgbtq, setLgbtq] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => { setRows(null); api<{ items: Row[] }>(`/naturist-league?sort=${sort}${lgbtq ? "&lgbtq=true" : ""}`).then((r) => setRows(r.items)).catch(() => setRows([])); }, [sort, lgbtq]);
  return (
    <section data-testid="naturist-league" className="mt-12 rounded-3xl border border-[#FDBA74]/30 bg-[#0B1724]/80 p-4">
      <h2 className="font-mono text-[10px] uppercase tracking-[0.25em] text-[#FDBA74]">naturist beach league · rated by visitors</h2>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {TABS.map(([k, label]) => <button key={k} data-testid={`naturist-league-tab-${k}`} onClick={() => setSort(k)} className={`rounded-full px-3 py-1 font-mono text-[11px] ${sort === k ? "bg-[#FDBA74] text-[#070F18]" : "border border-[#1E3A57] text-[#C9DCEC] hover:border-[#FDBA74]"}`}>{label}</button>)}
        <button data-testid="naturist-league-lgbtq" onClick={() => setLgbtq(!lgbtq)} aria-pressed={lgbtq} className={`rounded-full px-3 py-1 font-mono text-[11px] ${lgbtq ? "bg-gradient-to-r from-[#F87171] via-[#FBBF24] to-[#818CF8] text-[#070F18]" : "border border-[#1E3A57] text-[#C9DCEC]"}`}>LGBTQ+ friendly</button>
      </div>
      {rows === null ? <p className="mt-3 text-sm text-[#8BA2B9]">loading…</p> : !rows.length ? <p data-testid="naturist-league-empty" className="mt-3 text-sm text-[#8BA2B9]">no ratings yet · open a naturist beach on the map and rate how quiet and respectful it is</p> : (
        <ol className="mt-3 space-y-1.5">{rows.map((r, i) => (
          <li key={r.key} data-testid={`naturist-league-${i}`} className="flex items-baseline gap-3 text-sm">
            <span className="w-5 shrink-0 text-right font-mono text-[11px] text-[#577390]">{i + 1}</span>
            {r.slug ? <Link to={`/beach/${r.slug}`} className="min-w-0 flex-1 truncate font-semibold hover:text-[#FDBA74]">{r.name}</Link> : <span className="min-w-0 flex-1 truncate font-semibold">{r.name}</span>}
            <RainbowBadge source={r.lgbtq} testId={`naturist-league-rainbow-${i}`} short />
            <span className="shrink-0 font-mono text-[11px] text-[#C9DCEC]">quiet {r.rating.quiet} · respect {r.rating.respect} · {r.rating.n} {r.rating.n === 1 ? "vote" : "votes"}</span>
          </li>))}</ol>)}
      <p className="mt-2 text-[10px] text-[#577390]">LGBTQ+ friendly comes from Wikipedia, OpenStreetMap tags or at least 2 visitors saying so</p>
    </section>
  );
}
