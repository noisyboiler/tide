import { useEffect, useRef, useState } from "react";
import { ExternalLink, Video, X } from "lucide-react";
import { api } from "../lib/api";
import { track } from "../lib/track";

export interface Cam { source?: string; id: number | string; title: string; preview: string; link: string; detail?: string | null; live: boolean; km: number | null; beach: boolean; updated?: string | null; lat?: number; lon?: number; place?: string }

const ago = (iso?: string | null) => {
  if (!iso) return "";
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  return m < 60 ? `${Math.max(m, 1)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};

export function BeachWebcams({ slug, name }: { slug: string; name: string }) {
  const [cams, setCams] = useState<Cam[] | null | undefined>(undefined);
  const [open, setOpen] = useState<Cam | null>(null);
  const [retried, setRetried] = useState(false);
  const current = useRef(slug);
  current.current = slug;
  const load = (refresh = false) => {
    const want = slug;
    api<{ items: Cam[] }>(`/beach-pages/${want}/webcams${refresh ? "?refresh=true" : ""}`)
      .then((r) => current.current === want && setCams(r.items)).catch(() => current.current === want && setCams(null));
  };
  useEffect(() => { setCams(undefined); setRetried(false); load(); }, [slug]); // eslint-disable-line react-hooks/exhaustive-deps
  if (cams === null) return <p data-testid="beach-webcams-error" className="mt-10 font-mono text-[11px] text-[#8BA2B9]">webcams are out of reach right now · try again later</p>;
  if (!cams?.some((c) => c.live)) return null;
  const expired = () => { if (!retried) { setRetried(true); load(true); } };
  const shown = cams.filter((c) => c.live);
  return (
    <section data-testid="beach-webcams" className="mt-10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em] text-[#7DD3FC]"><Video size={13} /> webcams near {name}</h2>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((c, i) => (
          <button key={c.id} data-testid={`beach-webcam-${i}`} onClick={() => { setOpen(c); track("webcam_open", { beach_slug: slug }); }}
            className="group overflow-hidden rounded-2xl border border-[#1E3A57] bg-[#0B1724] text-left transition-colors hover:border-[#38BDF8]">
            <div className="relative aspect-video overflow-hidden bg-[#102235]">
              <img src={c.preview} alt={`Webcam view: ${c.title}`} loading="lazy" onError={expired} className="h-full w-full object-cover" />
              <span className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-[#070F18]/80 px-2 py-0.5 font-mono text-[10px] text-[#F0F9FF]">
                <span className={`h-1.5 w-1.5 rounded-full ${c.live ? "animate-pulse bg-[#FF6B6B]" : "bg-[#34D399]"}`} />{c.live ? "live" : "timelapse"}{c.source === "youtube" ? " · youtube" : ""}
              </span>
            </div>
            <div className="p-3">
              <p className="truncate text-sm font-semibold group-hover:text-[#7DD3FC]">{c.title}</p>
              <p className="font-mono text-[10px] text-[#8BA2B9]">{c.km == null ? c.place : c.km < 0.3 ? "at the beach" : c.km < 10 ? `${c.km.toFixed(1)} km away` : `${Math.round(c.km)} km away`}{c.updated ? ` · updated ${ago(c.updated)}` : ""}</p>
            </div>
          </button>
        ))}
      </div>
      <p className="mt-3 font-mono text-[10px] text-[#577390]">
        webcams provided by <a href="https://www.windy.com/" target="_blank" rel="noreferrer" className="underline hover:text-[#C9DCEC]">windy.com</a> ·{" "}
        <a href="https://www.windy.com/webcams/add" target="_blank" rel="noreferrer" className="underline hover:text-[#C9DCEC]">add a webcam</a>
      </p>
      {open && <WebcamViewer cam={open} onClose={() => setOpen(null)} />}
    </section>
  );
}

export function WebcamViewer({ cam, onClose }: { cam: Cam; onClose: () => void }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  return (
        <div data-testid="webcam-viewer" role="dialog" aria-label={cam.title} className="fixed inset-0 z-[1200] flex items-center justify-center bg-[#050B13]/90 p-4 backdrop-blur-md" onClick={() => onClose()}>
          <div className="w-full max-w-4xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between gap-3">
              <p className="truncate font-display font-semibold">{cam.title}</p>
              <div className="flex items-center gap-2">
                {cam.detail && <a href={cam.detail} target="_blank" rel="noreferrer" data-testid="webcam-on-windy" className="flex items-center gap-1 font-mono text-[11px] text-[#C9DCEC] hover:text-white">on {cam.source === "youtube" ? "youtube" : "windy"} <ExternalLink size={12} /></a>}
                <button data-testid="webcam-close" onClick={() => onClose()} aria-label="Close webcam" className="rounded-full border border-[#1E3A57] p-1.5 hover:border-[#38BDF8]"><X size={16} /></button>
              </div>
            </div>
            <div className="aspect-video overflow-hidden rounded-2xl border border-[#1E3A57] bg-black">
              <iframe src={cam.link} title={cam.title} allow="autoplay; fullscreen" allowFullScreen className="h-full w-full border-0" />
            </div>
          </div>
        </div>
  );
}

export function NearestCam({ slug, name }: { slug: string; name: string }) {
  const [cam, setCam] = useState<Cam | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setCam(null);
    api<{ items: Cam[] }>(`/beach-pages/${slug}/webcams`).then((r) => {
      const near = r.items.filter((c) => c.live && c.km != null && c.km <= 5).sort((a, b) => (a.km ?? 9) - (b.km ?? 9));
      setCam(near[0] || null);
    }).catch(() => {});
  }, [slug]);
  if (!cam) return null;
  return (
    <>
      <button data-testid="beach-page-nearest-cam" onClick={() => { setOpen(true); track("webcam_open", { beach_slug: slug, top: true }); }}
        className="group mt-6 flex w-full items-center gap-4 overflow-hidden rounded-2xl border border-[#FF6B6B]/40 bg-[#0B1724]/80 p-2 pr-4 text-left backdrop-blur-xl transition-colors hover:border-[#FF6B6B]">
        <span className="relative aspect-video w-36 shrink-0 overflow-hidden rounded-xl bg-[#102235] sm:w-48">
          <img src={cam.preview} alt={`Live webcam near ${name}`} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
          <span className="absolute left-1.5 top-1.5 flex items-center gap-1 rounded-full bg-[#070F18]/80 px-2 py-0.5 font-mono text-[10px]"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#FF6B6B]" />live</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-mono text-[10px] uppercase tracking-[0.25em] text-[#FCA5A5]">live cam {cam.km! < 0.3 ? "at the beach" : `${cam.km!.toFixed(1)} km away`}</span>
          <span data-testid="beach-page-nearest-cam-title" className="mt-1 block truncate text-sm font-semibold group-hover:text-[#FCA5A5]">{cam.title}</span>
          <span className="mt-0.5 block font-mono text-[10px] text-[#8BA2B9]">tap to watch · via {cam.source === "youtube" ? `YouTube · ${cam.place}` : "windy.com"}</span>
        </span>
        <Video size={18} className="shrink-0 text-[#FCA5A5]" />
      </button>
      {open && <WebcamViewer cam={cam} onClose={() => setOpen(false)} />}
    </>
  );
}
