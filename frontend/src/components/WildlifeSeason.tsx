import { useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import { api } from "../lib/api";

interface Kind { months: number[]; total: number; best: number[] }
interface Season { kinds: Record<string, Kind>; km?: number; error?: string }

const M = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const COLOUR: Record<string, string> = { seals: "#CBD5E1", dolphins: "#67E8F9", puffins: "#FDBA74" };

function bestText(best: number[]) {
  return best.length >= 10 ? "all year" : best.map((m) => NAMES[m - 1].slice(0, 3)).join(", ");
}

export function WildlifeSeason({ slug }: { slug: string }) {
  const [s, setS] = useState<Season | null>(null);
  useEffect(() => { setS(null); api<Season>(`/beach-pages/${slug}/wildlife-season`).then(setS).catch(() => {}); }, [slug]);
  const kinds = Object.entries(s?.kinds || {});
  if (!kinds.length) return null;
  const now = new Date().getMonth();
  return (
    <section data-testid="wildlife-season" className="mt-6 rounded-3xl border border-[#67E8F9]/25 bg-[#0B1724]/80 p-5 backdrop-blur-xl">
      <h2 className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#67E8F9]"><CalendarDays size={12} /> best months for seals, dolphins and puffins</h2>
      <div className="mt-4 space-y-4">{kinds.map(([k, v]) => {
        const top = Math.max(...v.months);
        return (
          <div key={k} data-testid={`wildlife-season-${k}`}>
            <p className="flex items-baseline justify-between text-sm"><span className="font-semibold capitalize">{k}</span><span className="font-mono text-[10px] text-[#8BA2B9]">best: {bestText(v.best)} · {v.total} sightings</span></p>
            <div className="mt-1.5 grid grid-cols-12 gap-1">{v.months.map((n, i) => (
              <span key={i} title={`${NAMES[i]}: ${n} sightings`} className="flex flex-col items-center gap-0.5">
                <span className={`h-6 w-full rounded ${i === now ? "ring-1 ring-white/70" : ""}`} style={{ background: COLOUR[k], opacity: n ? 0.15 + 0.85 * (n / top) : 0.06 }} />
                <span className={`font-mono text-[9px] ${i === now ? "text-white" : "text-[#577390]"}`}>{M[i]}</span>
              </span>
            ))}</div>
          </div>
        );
      })}</div>
      <p className="mt-3 text-[10px] text-[#577390]">confirmed iNaturalist sightings within {s?.km || 25} km, by month across all years. darker means more sightings; the outlined month is now</p>
    </section>
  );
}
