import { useEffect, useState } from "react";
import { api } from "../lib/api";

export interface SwimScore { score: number; water_temp: number; wave_height: number; daylight: number }
interface Day extends SwimScore { date: string; label: string }

export const scoreColour = (n: number) => (n >= 75 ? "#34D399" : n >= 50 ? "#FBBF24" : n >= 25 ? "#FB923C" : "#FF6B6B");

export function ScoreRing({ score, size = 56, testId }: { score: number; size?: number; testId?: string }) {
  const c = scoreColour(score);
  return (
    <span data-testid={testId} aria-label={`swim score ${score} out of 100`} className="relative flex shrink-0 items-center justify-center rounded-full"
      style={{ width: size, height: size, background: `conic-gradient(${c} ${score * 3.6}deg, #102235 0deg)` }}>
      <span className="flex items-center justify-center rounded-full bg-[#0B1724] font-display font-bold" style={{ width: size - 12, height: size - 12, color: c, fontSize: size * 0.32 }}>{score}</span>
    </span>
  );
}

export function BeachSwimScore({ slug }: { slug: string }) {
  const [data, setData] = useState<{ current: SwimScore | null; days: Day[] } | null>(null);
  useEffect(() => { api<{ current: SwimScore | null; days: Day[] }>(`/beach-pages/${slug}/swim`).then(setData).catch(() => {}); }, [slug]);
  if (!data) return null;
  const best = [...data.days].sort((a, b) => b.score - a.score).slice(0, 2).map((d) => d.date);
  return (
    <div data-testid="beach-swim-score" className="mt-4">
      {data.current && (
        <div className="flex items-center gap-3">
          <ScoreRing score={data.current.score} testId="beach-swim-score-ring" />
          <p className="text-xs text-[#C9DCEC]">
            <span className="block font-display text-sm font-semibold text-[#F0F9FF]">swim score now</span>
            sea {Math.round(data.current.water_temp)}°C · waves {data.current.wave_height.toFixed(1)} m · {data.current.daylight} h daylight
          </p>
        </div>
      )}
      {data.days.length > 0 && (
        <div className="mt-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#8BA2B9]">best days ahead</p>
          <div className="mt-2 grid grid-cols-7 gap-1">
            {data.days.map((d) => {
              const top = best.includes(d.date);
              return (
                <div key={d.date} data-testid={`swim-day-${d.date}`} title={`${d.label}: sea ${Math.round(d.water_temp)}°C, waves ${d.wave_height.toFixed(1)} m`}
                  className={`flex flex-col items-center rounded-xl px-1 py-2 ${top ? "bg-[#34D399]/10 ring-1 ring-[#34D399]/50" : "bg-[#070F18]/70"}`}>
                  <span className="font-mono text-[10px] text-[#8BA2B9]">{d.label}</span>
                  <span className="font-display text-sm font-bold" style={{ color: scoreColour(d.score) }}>{d.score}</span>
                  <span className="h-1 w-full max-w-[28px] overflow-hidden rounded-full bg-[#102235]"><span className="block h-full rounded-full" style={{ width: `${d.score}%`, background: scoreColour(d.score) }} /></span>
                  {top && <span className="mt-1 font-mono text-[8px] uppercase tracking-wider text-[#6EE7B7]">best</span>}
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-[10px] text-[#577390]">daytime averages, 9am to 6pm · 40% warm water, 40% small waves, 20% daylight</p>
        </div>
      )}
    </div>
  );
}
