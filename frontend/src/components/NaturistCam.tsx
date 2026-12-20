import { useEffect, useState } from "react";
import { api } from "../lib/api";

interface Cam { id: string; title: string; preview: string; link: string; km: number | null }

export function NaturistCam({ lat, lon, compact = false, testId }: { lat: number; lon: number; compact?: boolean; testId: string }) {
  const [cam, setCam] = useState<Cam | null>(null);
  useEffect(() => {
    let live = true;
    api<{ items: Cam[] }>(`/naturist-cams?lat=${lat.toFixed(3)}&lon=${lon.toFixed(3)}`).then((r) => live && setCam(r.items[0] || null)).catch(() => {});
    return () => { live = false; };
  }, [lat, lon]);
  if (!cam) return null;
  return (
    <a href={cam.link} target="_blank" rel="noreferrer" data-testid={testId} title={cam.title}
      className={`flex shrink-0 items-center gap-2 rounded-full border border-[#FCA5A5]/40 font-mono text-[10px] text-[#FCA5A5] transition-colors hover:border-[#FCA5A5] ${compact ? "w-fit px-2 py-1" : "px-2 py-1.5"}`}>
      {!compact && <img src={cam.preview} alt={cam.title} loading="lazy" className="h-6 w-9 rounded object-cover" />}
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#EF4444]" /> live cam{cam.km != null ? ` · ${cam.km < 1 ? "<1" : Math.round(cam.km)} km` : ""}
    </a>
  );
}
