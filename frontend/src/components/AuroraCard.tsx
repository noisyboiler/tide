import { useEffect, useState } from "react";
import { Cloud, Sparkles } from "lucide-react";
import { api } from "../lib/api";

interface Aurora { show: boolean; hemisphere?: string; status?: "light" | "dark"; text?: string; chance?: number; level?: string; activity?: number; kp?: number;
  clouds?: number | null; dark_from?: string; dark_to?: string }

const TONE: Record<string, string> = { high: "#4ADE80", fair: "#A3E635", low: "#FBBF24", "very low": "#8BA2B9" };

export function AuroraCard({ slug, lat }: { slug: string; lat: number }) {
  const [a, setA] = useState<Aurora | null>(null);
  useEffect(() => {
    setA(null);
    if (Math.abs(lat) < 50) return;
    api<Aurora>(`/beach-pages/${slug}/aurora`).then(setA).catch(() => {});
  }, [slug, lat]);
  if (!a?.show) return null;
  const lights = a.hemisphere === "southern" ? "southern lights" : "northern lights";
  const tone = TONE[a.level || "very low"];
  return (
    <section data-testid="aurora-card" className="mt-10 overflow-hidden rounded-3xl border border-[#1E3A57] bg-[radial-gradient(ellipse_at_top,rgba(74,222,128,0.14),transparent_60%),#0B1724] p-5">
      <h2 className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em] text-[#86EFAC]"><Sparkles size={13} /> {lights} tonight</h2>
      {a.status === "light" ? <p data-testid="aurora-light" className="mt-3 text-sm text-[#C9DCEC]">{a.text}</p> : (
        <div className="mt-4 flex flex-wrap items-center gap-6">
          <div className="flex items-baseline gap-2">
            <span data-testid="aurora-chance" className="font-display text-5xl font-bold" style={{ color: tone }}>{a.chance && a.chance >= 1 ? `${a.chance}%` : "<1%"}</span>
            <span className="font-mono text-xs uppercase" style={{ color: tone }}>{a.level} chance</span>
          </div>
          <ul className="space-y-1 font-mono text-[11px] text-[#C9DCEC]">
            <li data-testid="aurora-dark">{a.dark_from === a.dark_to ? "dark around the clock" : `dark from ${a.dark_from} to ${a.dark_to}`}</li>
            <li>aurora activity {a.activity}% · Kp {a.kp}</li>
            {a.clouds != null && <li className="flex items-center gap-1"><Cloud size={11} /> {a.clouds}% cloud tonight</li>}
          </ul>
        </div>
      )}
      <p className="mt-3 text-[10px] text-[#577390]">space weather: NOAA SWPC · a rough guide, auroras are hard to predict. look away from town lights, towards the {a.hemisphere === "southern" ? "south" : "north"}</p>
    </section>
  );
}
