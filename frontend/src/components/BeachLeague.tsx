import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, Trophy } from "lucide-react";
import { api } from "../lib/api";

interface Country { name: string; slug: string; count: number }
export interface LeagueRow { name: string; slug: string; count: number; to: string }

const MEDAL = ["#FCD34D", "#E2E8F0", "#FDBA74"];

export function BeachLeague({ className = "" }: { className?: string }) {
  const [rows, setRows] = useState<LeagueRow[] | null>(null);
  const [total, setTotal] = useState(0);
  useEffect(() => {
    api<{ countries: Country[]; total: number }>("/beach-pages").then((r) => { setRows(r.countries.map((c) => ({ ...c, to: `/beaches/${c.slug}` }))); setTotal(r.total); }).catch(() => setRows([]));
  }, []);
  if (!rows?.length) return null;
  return <League rows={rows} title="beach league table" summary={`${total.toLocaleString()} beaches · ${rows.length} countries`} unit="countries" testid="beach-league" className={className} />;
}

export function League({ rows: raw, title, summary, unit, testid, className = "", note = "beaches found on Tide so far. new coasts are still being added, so the table keeps changing", max }: { rows: LeagueRow[]; title: string; summary: string; unit: string; testid: string; className?: string; note?: string; max?: number }) {
  const [all, setAll] = useState(false);
  const rows = [...raw].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  const top = max ?? rows[0].count;
  const shown = all ? rows : rows.slice(0, 10);
  return (
    <section data-testid={testid} className={`${className} max-w-2xl rounded-3xl border border-[#1E3A57]/70 bg-[#070F18]/60 p-4 backdrop-blur-md`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.25em] text-[#FCD34D]"><Trophy size={12} /> {title}</h2>
        <span data-testid={`${testid}-total`} className="font-mono text-[10px] text-[#8BA2B9]">{summary}</span>
      </div>
      <ol className="mt-3 space-y-1">
        {shown.map((c, i) => (
          <li key={c.slug}>
            <Link to={c.to} data-testid={`${testid}-row-${c.slug}`} className="group grid grid-cols-[2rem_1fr_4.5rem] items-center gap-2 rounded-lg px-1 py-1 transition-colors hover:bg-[#0B1724]">
              <span className="text-center font-display text-sm font-bold" style={{ color: MEDAL[i] || "#577390" }}>{i + 1}</span>
              <span className="min-w-0">
                <span className="block truncate text-sm group-hover:text-[#7DD3FC]">{c.name}</span>
                <span className="mt-0.5 block h-1 overflow-hidden rounded-full bg-[#1E3A57]/60">
                  <span className="block h-full rounded-full bg-gradient-to-r from-[#0EA5E9] to-[#7DD3FC]" style={{ width: `${Math.max(2, (c.count / top) * 100)}%` }} />
                </span>
              </span>
              <span className="text-right font-mono text-xs text-[#C9DCEC]">{c.count.toLocaleString()}</span>
            </Link>
          </li>
        ))}
      </ol>
      {rows.length > 10 && (
        <button data-testid={`${testid}-toggle`} onClick={() => setAll((v) => !v)} className="mt-2 flex items-center gap-1 font-mono text-[11px] text-[#7DD3FC] hover:text-white">
          <ChevronDown size={13} className={`transition-transform ${all ? "rotate-180" : ""}`} /> {all ? "show top 10" : `show all ${rows.length} ${unit}`}
        </button>
      )}
      <p className="mt-2 text-[9px] text-[#577390]">{note}</p>
    </section>
  );
}

export function SwimLeague({ className = "" }: { className?: string }) {
  const [rows, setRows] = useState<LeagueRow[] | null>(null);
  useEffect(() => { api<{ items: LeagueRow[] }>("/swim-league").then((r) => setRows(r.items)).catch(() => setRows([])); }, []);
  if (!rows?.length) return null;
  return <League rows={rows} max={100} title="best swimming league" summary="average swim score out of 100, right now" unit="regions" testid="swim-league" className={className}
    note="each region's beaches averaged on today's sea temperature, waves and daylight. regions need at least 5 scored beaches. an estimate, not a safety check" />;
}

export function VisitLeague({ className = "" }: { className?: string }) {
  const [rows, setRows] = useState<LeagueRow[] | null>(null);
  useEffect(() => {
    api<{ items: { slug: string; name: string; area: string; count: number }[] }>("/most-visited")
      .then((r) => setRows(r.items.map((b) => ({ name: `${b.name}${b.area ? ` · ${b.area.split(",").slice(-1)[0].trim()}` : ""}`, slug: b.slug, count: b.count, to: `/beach/${b.slug}` })))).catch(() => setRows([]));
  }, []);
  if (!rows?.length) return null;
  return <League rows={rows} title="most visited beaches" summary="page visits on Tide" unit="beaches" testid="visit-league" className={className} note="how often each beach page has been opened on Tide. updates every few minutes" />;
}
