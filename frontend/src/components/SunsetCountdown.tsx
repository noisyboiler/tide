import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Sunset, Video } from "lucide-react";
import { api } from "../lib/api";
import { Cam, WebcamViewer } from "./BeachWebcams";

const left = (ms: number) => { const m = Math.round(ms / 60000); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };

export function SunsetCountdown({ slug }: { slug: string }) {
  const [sun, setSun] = useState<{ sunset: string | null; sunset_utc: string | null; polar: string | null } | null>(null);
  const [cam, setCam] = useState<Cam | null>(null);
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    setSun(null); setCam(null);
    api<{ sunset: string | null; sunset_utc: string | null; polar: string | null }>(`/beach-pages/${slug}/sun`).then(setSun).catch(() => {});
    api<{ items: Cam[] }>(`/beach-pages/${slug}/webcams`).then((r) => setCam(r.items.filter((c) => c.live && c.km != null && c.km <= 50).sort((a, b) => (a.km ?? 99) - (b.km ?? 99))[0] || null)).catch(() => {});
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, [slug]);
  if (!sun || sun.polar || !sun.sunset_utc) return null;
  const ms = new Date(sun.sunset_utc).getTime() - now;
  return (
    <div data-testid="sunset-countdown" className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-full border border-[#F59E0B]/40 bg-[#1A1208]/60 px-4 py-2 text-sm backdrop-blur-md sm:w-fit">
      <span className="flex items-center gap-1.5 text-[#FCD34D]"><Sunset size={15} />
        <span data-testid="sunset-countdown-text">{ms > 0 ? <>sunset in <b>{left(ms)}</b> · {sun.sunset}</> : ms > -30 * 60000 ? <>the sun is setting now · {sun.sunset}</> : <>sunset was at {sun.sunset} today</>}</span>
      </span>
      {cam ? <button data-testid="sunset-countdown-cam" onClick={() => setOpen(true)} className="flex items-center gap-1 font-mono text-[11px] text-[#FDBA74] hover:text-white">
          <Video size={12} /> watch it live{cam.km! > 0.3 ? `, ${cam.km!.toFixed(1)} km away` : ""}</button>
        : <Link to="/sunset-cams" data-testid="sunset-countdown-cams" className="flex items-center gap-1 font-mono text-[11px] text-[#FDBA74] hover:text-white"><Video size={12} /> sunset cams now</Link>}
      {open && cam && <WebcamViewer cam={cam} onClose={() => setOpen(false)} />}
    </div>
  );
}
