import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Sunrise, Sunset } from "lucide-react";
import { api } from "../lib/api";
import { usePageMeta } from "../lib/seo";
import { track } from "../lib/track";
import { Logo } from "../components/Logo";
import { Cam, WebcamViewer } from "../components/BeachWebcams";

type SunCam = Cam & { sun: number; minutes: number };

const placeOf = (p?: string) => (p ?? "").split(", ").filter((x) => x && x.toLowerCase() !== "unknown").join(", ");
const when = (c: SunCam, rise: boolean) => rise
  ? (c.sun < -0.8 ? `sun rises in ~${Math.max(c.minutes, 2)} min` : c.sun < 0.5 ? "sun is rising now" : "just after sunrise")
  : (c.sun > 0.5 ? `sun sets in ~${Math.max(c.minutes, 2)} min` : c.sun > -0.8 ? "sun is setting now" : "just after sunset");

export default function SunsetCams({ phase = "sunset" }: { phase?: "sunset" | "sunrise" }) {
  const rise = phase === "sunrise";
  usePageMeta(`${rise ? "Sunrise" : "Sunset"} beach cams, live right now · Tide`, `Live beach webcams where the sun is ${rise ? "rising" : "setting"} at this very moment, from around the world.`, `/${phase}-cams`);
  const [cams, setCams] = useState<SunCam[] | null | undefined>(undefined);
  const [open, setOpen] = useState<SunCam | null>(null);
  useEffect(() => {
    setCams(undefined);
    const load = () => api<{ items: SunCam[] }>(`/sun-cams?phase=${phase}`).then((r) => setCams(r.items)).catch(() => setCams((c) => c ?? null));
    load();
    const t = setInterval(load, 8 * 60 * 1000);
    return () => clearInterval(t);
  }, [phase]);
  return (
    <div data-testid="sunset-cams-page" className="min-h-screen bg-[#070F18] px-6 py-10 text-[#F0F9FF]">
      <div className="mx-auto max-w-5xl">
        <div className="flex items-center justify-between">
          <Link to="/" aria-label="Back to Tide"><Logo /></Link>
          <Link to="/beaches" className="flex items-center gap-1.5 font-mono text-xs text-[#C9DCEC] hover:text-white"><ArrowLeft size={13} /> all beaches</Link>
        </div>
        <p className="mt-12 flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em] text-[#FB923C]">{rise ? <Sunrise size={13} /> : <Sunset size={13} />} beach collection</p>
        <h1 data-testid="sunset-cams-title" className="mt-2 font-display text-4xl font-bold tracking-tight sm:text-5xl">{phase} cams</h1>
        <p className="mt-3 max-w-2xl text-sm text-[#C9DCEC]">live beach webcams where the sun is {rise ? "coming up" : "going down"} right now. the list follows the {phase} around the world, so come back any time</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link to={rise ? "/sunset-cams" : "/sunrise-cams"} data-testid="sun-cams-switch" className="flex items-center gap-1 rounded-full border border-[#FB923C]/50 px-3 py-1.5 font-mono text-[11px] text-[#FDBA74] hover:border-[#FB923C]">{rise ? "sunset cams" : "sunrise cams"} <ArrowRight size={11} /></Link>
          {[["surf", "surf today"], ["family", "calm for families"], ["coves", "hidden coves"]].map(([k, l]) => (
            <Link key={k} to={`/collections/${k}`} className="flex items-center gap-1 rounded-full border border-[#1E3A57] px-3 py-1.5 font-mono text-[11px] text-[#C9DCEC] hover:border-[#38BDF8]">{l} <ArrowRight size={11} /></Link>
          ))}
        </div>
        {cams === undefined ? <p className="mt-10 font-mono text-xs text-[#8BA2B9]">following the sun…</p>
          : cams === null ? <p data-testid="sunset-cams-error" className="mt-10 text-sm text-[#8BA2B9]">webcams are out of reach right now · try again later</p>
          : cams.length === 0 ? <p data-testid="sunset-cams-empty" className="mt-10 text-sm text-[#8BA2B9]">the sun is {rise ? "rising" : "setting"} over open ocean right now. check back in a little while</p>
          : (
            <div data-testid="sunset-cams-grid" className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {cams.map((c, i) => (
                <button key={c.id} data-testid={`sunset-cam-${i}`} onClick={() => { setOpen(c); track("sunset_cam_open"); }}
                  className="group overflow-hidden rounded-2xl border border-[#1E3A57] bg-[#0B1724] text-left transition-colors hover:border-[#FB923C]">
                  <div className="relative aspect-video overflow-hidden bg-[#102235]">
                    <img src={c.preview} alt={`Webcam view: ${c.title}`} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                    <span className="absolute left-2 top-2 rounded-full bg-[#070F18]/80 px-2 py-0.5 font-mono text-[10px] text-[#FDBA74]">{when(c, rise)}</span>
                  </div>
                  <div className="p-3">
                    <p className="truncate text-sm font-semibold group-hover:text-[#FDBA74]">{c.title.replace(/\s*›\s*(north|south|east|west)[\w-]*:?\s*/i, " · ").replace(/\s*·\s*$/, "")}</p>
                    <p className="truncate font-mono text-[10px] text-[#8BA2B9]">{placeOf(c.place)}{c.live ? " · live" : " · timelapse"}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        <p className="mt-4 font-mono text-[10px] text-[#577390]">webcams provided by <a href="https://www.windy.com/" target="_blank" rel="noreferrer" className="underline hover:text-[#C9DCEC]">windy.com</a></p>
      </div>
      {open && <WebcamViewer cam={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
