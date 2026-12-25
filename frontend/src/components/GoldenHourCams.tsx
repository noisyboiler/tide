import { useEffect, useState } from "react";
import { Sunset } from "lucide-react";
import { api } from "../lib/api";
import { Cam, WebcamViewer } from "./BeachWebcams";

type SunCam = Cam & { sun: number; phase: "sunrise" | "sunset" };

export function GoldenHourCams({ className = "" }: { className?: string }) {
  const [cams, setCams] = useState<SunCam[]>([]);
  const [open, setOpen] = useState<SunCam | null>(null);
  useEffect(() => {
    Promise.all((["sunset", "sunrise"] as const).map((p) => api<{ items: SunCam[] }>(`/sun-cams?phase=${p}`).then((r) => r.items.map((c) => ({ ...c, phase: p }))).catch(() => [])))
      .then(([a, b]) => { const out: SunCam[] = []; for (let i = 0; i < Math.max(a.length, b.length); i++) { if (a[i]) out.push(a[i]); if (b[i]) out.push(b[i]); } setCams(out.slice(0, 12)); });
  }, []);
  if (!cams.length) return null;
  return (
    <section data-testid="golden-hour-cams" className={`${className} rounded-3xl border border-[#F59E0B]/40 bg-[#1A1208]/60 p-4 backdrop-blur-md`}>
      <h2 className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#FCD34D]"><Sunset size={12} /> golden hour right now</h2>
      <div className="-mx-1 mt-3 flex snap-x gap-3 overflow-x-auto px-1 pb-1">{cams.map((c, i) => (
        <button key={c.id} data-testid={`golden-cam-${i}`} onClick={() => setOpen(c)} className="group w-44 shrink-0 snap-start text-left">
          <span className="relative block aspect-video overflow-hidden rounded-xl bg-[#102235]">
            <img src={c.preview} alt={c.title} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
            <span className="absolute left-1.5 top-1.5 flex items-center gap-1 rounded-full bg-[#070F18]/80 px-2 py-0.5 font-mono text-[10px]"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#FF6B6B]" />{c.phase}</span>
          </span>
          <span className="mt-1.5 block truncate text-xs font-semibold group-hover:text-[#FCD34D]">{c.title}</span>
          <span className="block truncate font-mono text-[10px] text-[#8BA2B9]">{c.place}</span>
        </button>))}
      </div>
      {open && <WebcamViewer cam={open} onClose={() => setOpen(null)} />}
    </section>
  );
}
