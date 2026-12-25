import { useEffect, useState } from "react";
import { Wind } from "lucide-react";
import { api } from "../lib/api";

interface W { ratings: Record<string, number>; wind: number; gusts: number; wave: number | null; period: number | null; water_temp: number | null; wetsuit: string | null }
const WORDS = ["", "poor", "fair", "ok", "good", "great"];
const COL = ["", "#F87171", "#FB923C", "#FBBF24", "#86EFAC", "#4ADE80"];

export function Watersports({ slug }: { slug: string }) {
  const [w, setW] = useState<W | null>(null);
  useEffect(() => { setW(null); api<W>(`/beach-pages/${slug}/watersports`).then(setW).catch(() => {}); }, [slug]);
  if (!w) return null;
  return (
    <section data-testid="beach-watersports" className="mt-10 rounded-3xl border border-[#1E3A57] bg-[#0B1724]/80 p-5 backdrop-blur-xl">
      <h2 className="flex items-center gap-2 font-display text-lg font-semibold"><Wind size={16} className="text-[#38BDF8]" /> watersports right now</h2>
      <p className="mt-1 font-mono text-[11px] text-[#8BA2B9]">wind {Math.round(w.wind)} km/h, gusts {Math.round(w.gusts)}{w.wave != null ? ` · waves ${w.wave.toFixed(1)} m${w.period ? ` every ${Math.round(w.period)}s` : ""}` : ""}{w.water_temp != null ? ` · water ${Math.round(w.water_temp)}°` : ""}</p>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{Object.entries(w.ratings).map(([k, r]) => (
        <li key={k} data-testid={`watersport-${k}`} className="flex items-center justify-between rounded-2xl bg-[#070F18]/70 px-3 py-2.5">
          <span className="text-sm">{k}</span>
          <span className="flex items-center gap-2"><span className="flex gap-0.5">{[1, 2, 3, 4, 5].map((i) => <span key={i} className="h-2 w-3 rounded-sm" style={{ background: i <= r ? COL[r] : "#1E3A57" }} />)}</span>
            <span className="w-10 text-right font-mono text-[11px]" style={{ color: COL[r] }}>{WORDS[r]}</span></span>
        </li>))}
      </ul>
      {w.wetsuit && <p data-testid="beach-watersports-wetsuit" className="mt-3 text-sm text-[#C9DCEC]">wetsuit: <b>{w.wetsuit}</b></p>}
      <p className="mt-2 text-[10px] text-[#577390]">a guide from the live wind and wave forecast, not a safety check. always ask local schools or lifeguards</p>
    </section>
  );
}
