import { useEffect, useState } from "react";
import { Video } from "lucide-react";
import { api } from "../lib/api";
import { track } from "../lib/track";
import { Cam, WebcamViewer } from "./BeachWebcams";

export function CamOfTheDay({ className = "" }: { className?: string }) {
  const [cam, setCam] = useState<Cam | null>(null);
  const [open, setOpen] = useState(false);
  const [broken, setBroken] = useState(false);
  useEffect(() => { api<{ cam: Cam | null }>("/cam-of-the-day").then((r) => setCam(r.cam)).catch(() => {}); }, []);
  if (!cam || broken) return null;
  return (
    <>
      <button data-testid="cam-of-the-day" onClick={() => { setOpen(true); track("cam_of_the_day_open"); }}
        className={`tide-rise group flex w-full max-w-md items-center gap-3 overflow-hidden rounded-2xl border border-[#7DD3FC]/25 bg-[#070F18]/60 p-2 pr-4 text-left backdrop-blur-md transition-colors hover:border-[#38BDF8] ${className}`}>
        <span className="relative h-16 w-28 shrink-0 overflow-hidden rounded-xl bg-[#102235]">
          <img src={cam.preview} alt={`Webcam view: ${cam.title}`} onError={() => setBroken(true)} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
          {cam.live && <span className="absolute left-1.5 top-1.5 flex items-center gap-1 rounded-full bg-[#070F18]/80 px-1.5 py-0.5 font-mono text-[9px]"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#FF6B6B]" />live</span>}
        </span>
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.22em] text-[#7DD3FC]"><Video size={11} /> cam of the day</span>
          <span data-testid="cam-of-the-day-title" className="block truncate font-display font-semibold text-[#F0F9FF] group-hover:text-[#A5E3FF]">{cam.title.split(":").pop()?.split("›").pop()?.trim() || cam.title}</span>
          <span className="block truncate text-[11px] text-[#8BA2B9]">{cam.place} · via windy.com</span>
        </span>
      </button>
      {open && <WebcamViewer cam={cam} onClose={() => setOpen(false)} />}
    </>
  );
}
