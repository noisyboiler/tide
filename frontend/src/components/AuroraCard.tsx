import { useEffect, useState } from "react";
import { Cloud, Sparkles, Video } from "lucide-react";
import { Cam, WebcamViewer } from "./BeachWebcams";
import { api } from "../lib/api";

interface Aurora { show: boolean; hemisphere?: string; status?: "light" | "dark"; text?: string; chance?: number; level?: string; activity?: number; kp?: number;
  clouds?: number | null; dark_from?: string; dark_to?: string; cams?: Cam[] }

const TONE: Record<string, string> = { high: "#4ADE80", fair: "#A3E635", low: "#FBBF24", "very low": "#8BA2B9" };

export function AuroraCard({ slug, lat }: { slug: string; lat: number }) {
  const [a, setA] = useState<Aurora | null>(null);
  const [cam, setCam] = useState<Cam | null>(null);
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
      {!!a.cams?.length && (
        <div data-testid="aurora-cams" className="mt-5">
          <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-[#86EFAC]"><Video size={11} /> watch the sky live</p>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {a.cams.map((c) => (
              <button key={c.id} data-testid={`aurora-cam-${c.id}`} onClick={() => setCam(c)} className="group overflow-hidden rounded-xl border border-[#1E3A57] bg-[#070F18] text-left transition-colors hover:border-[#4ADE80]">
                <img src={c.preview} alt={c.title} loading="lazy" className="aspect-video w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                <span className="block truncate px-2 py-1 text-[10px] text-[#C9DCEC]">{c.title}{c.km != null ? ` · ${Math.round(c.km)} km` : ""}</span>
              </button>
            ))}
          </div>
          <p className="mt-1 font-mono text-[9px] text-[#577390]">webcams by <a href="https://www.windy.com/webcams" target="_blank" rel="noreferrer" className="underline">windy.com</a></p>
        </div>
      )}
      {cam && <WebcamViewer cam={cam} onClose={() => setCam(null)} />}
      <p className="mt-3 text-[10px] text-[#577390]">space weather: NOAA SWPC · a rough guide, auroras are hard to predict. look away from town lights, towards the {a.hemisphere === "southern" ? "south" : "north"}</p>
    </section>
  );
}
