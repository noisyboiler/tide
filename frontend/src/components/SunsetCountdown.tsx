import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Sunrise, Sunset, Video } from "lucide-react";
import { api } from "../lib/api";
import { Cam, WebcamViewer } from "./BeachWebcams";

interface Sun { sunset: string | null; sunset_utc: string | null; sunrise: string | null; sunrise_utc: string | null; next_sunrise: string | null; next_sunrise_utc: string | null; polar: string | null }
const left = (ms: number) => { const m = Math.round(ms / 60000); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };

export function SunsetCountdown({ slug }: { slug: string }) {
  const [sun, setSun] = useState<Sun | null>(null);
  const [cam, setCam] = useState<Cam | null>(null);
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    setSun(null); setCam(null);
    api<Sun>(`/beach-pages/${slug}/sun`).then(setSun).catch(() => {});
    api<{ items: Cam[] }>(`/beach-pages/${slug}/webcams`).then((r) => setCam(r.items.filter((c) => c.live && c.km != null && c.km <= 50).sort((a, b) => (a.km ?? 99) - (b.km ?? 99))[0] || null)).catch(() => {});
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, [slug]);
  if (!sun || sun.polar || !sun.sunset_utc) return null;
  const toSet = new Date(sun.sunset_utc).getTime() - now;
  const rise = sun.sunrise_utc && new Date(sun.sunrise_utc).getTime() > now ? { at: sun.sunrise, t: sun.sunrise_utc } : sun.next_sunrise_utc ? { at: sun.next_sunrise, t: sun.next_sunrise_utc } : null;
  const dark = (toSet < -30 * 60000 || (sun.sunrise_utc && new Date(sun.sunrise_utc).getTime() > now)) && rise;
  const toRise = rise ? new Date(rise.t).getTime() - now : 0;
  return (
    <div data-testid="sunset-countdown" className={`mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-full border px-4 py-2 text-sm backdrop-blur-md sm:w-fit ${dark ? "border-[#F472B6]/40 bg-[#1A0D18]/60" : "border-[#F59E0B]/40 bg-[#1A1208]/60"}`}>
      {dark ? <span className="flex items-center gap-1.5 text-[#F9A8D4]"><Sunrise size={15} />
          <span data-testid="sunrise-countdown-text">sunrise in <b>{left(toRise)}</b> · {rise!.at}</span></span>
        : <span className="flex items-center gap-1.5 text-[#FCD34D]"><Sunset size={15} />
          <span data-testid="sunset-countdown-text">{toSet > 0 ? <>sunset in <b>{left(toSet)}</b> · {sun.sunset}</> : <>the sun is setting now · {sun.sunset}</>}</span></span>}
      {cam ? <button data-testid="sunset-countdown-cam" onClick={() => setOpen(true)} className="flex items-center gap-1 font-mono text-[11px] text-[#FDBA74] hover:text-white">
          <Video size={12} /> watch it live{cam.km! > 0.3 ? `, ${cam.km!.toFixed(1)} km away` : ""}</button>
        : <Link to={dark ? "/sunrise-cams" : "/sunset-cams"} data-testid="sunset-countdown-cams" className="flex items-center gap-1 font-mono text-[11px] text-[#FDBA74] hover:text-white"><Video size={12} /> {dark ? "sunrise" : "sunset"} cams now</Link>}
      {open && cam && <WebcamViewer cam={cam} onClose={() => setOpen(false)} />}
    </div>
  );
}
