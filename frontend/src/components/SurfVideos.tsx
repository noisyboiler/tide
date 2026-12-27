import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ExternalLink, Play, X } from "lucide-react";
import { api } from "../lib/api";

const VIDEOS: [string, string, string, string, string][] = [
  ["Nazar\u00e9 big waves", "Praia do Norte, Portugal", "yFEh_-tYTS0", "86 Feet / 26.21 Meters | Sebastian Steudtner Breaks Guinness World Record for Largest Surfed Wave", "SurferToday"],
  ["Pipeline barrels", "Oahu, Hawaii", "Yd4W15l7aNY", "Pipeline on Christmas Eve 2026 | Billy Kemper, Jack Robinson, Jamie O'Brien", "freesurf magazine"],
  ["Teahupo'o", "Tahiti, French Polynesia", "26KzUnEbTUs", "Surfing the Heaviest Wave in the World - Teahupoo", "Red Bull"],
  ["Jaws (Pe'ahi)", "Maui, Hawaii", "zMqQ3Kdp7jg", "JAWS \"EDDIE AIKAU SWELL\" BIGGEST WAVES EVER SURFED ? (RAW CLIPS)", "MROD MAUI"],
  ["Mavericks", "California, USA", "pnofv6aH03c", "SEND IT SATURDAY [RAW] /// MAVERICKS  session 12/19/26 #Surfing #MAVERICKS #POWERLINESPRODUCTIONS", "Powerlines Productions"],
  ["Jeffreys Bay", "South Africa", "2IupfdsHtcc", "J-BAY PUMPING 8FT SUPER SESSION, JOHN PUTS ON A CLINIC WITH JORDY, ETHAN, JOAO AND MORE!", "Nathan Florence"],
  ["Uluwatu", "Bali, Indonesia", "QEZwp00h6LQ", "Comprehensive Uluwatu Surf Guide - Bali, Indonesia", "Global Zoo - Surfing Videos"],
  ["Hossegor", "France", "i_baJTi5CT4", "INSANE BARRELS at LA GRAVIÈRE 🔥 Best Hossegor Surf in 10 Years | RAW Surf Session", "RIPITUP"],
  ["Cloudbreak", "Fiji", "xUqeJvsj8zY", "Cloudbreak Is Probably the Best Wave in the World – Here’s Why", "Surfline"],
  ["Snapper Rocks", "Gold Coast, Australia", "cJ8XtzDsLI8", "The Best Section of The Superbank is No Longer Snapper Rocks", "Raw Surfing"],
  ["Learn to surf", "beginner tips", "PBmijBB57Go", "How to Surf | 7 Tips Beginners Need to Know to Start Surfing", "Barefoot Surf"],
  ["Spot a rip current", "beach safety", "PuAlDTC_gIQ", "How to Spot a Rip Current", "Surf Life Saving Australia"],
];

type Video = (typeof VIDEOS)[number];

export function SurfVideos({ className = "" }: { className?: string }) {
  const [open, setOpen] = useState<Video | null>(null);
  const [fresh, setFresh] = useState<Video[] | null>(null);
  useEffect(() => { api<{ items: { id: string; title: string; author: string }[] }>("/surf-videos").then((r) => r.items.length >= 4 && setFresh(r.items.map((x) => [x.title, "new this fortnight", x.id, x.title, x.author] as Video))).catch(() => {}); }, []);
  const list = fresh || VIDEOS;
  return (
    <section data-testid="surf-videos" className={`${className} rounded-3xl border border-[#FF4E45]/30 bg-[#070F18]/60 p-4 backdrop-blur-md`}>
      <h2 className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#FF8A80]"><Play size={12} /> surfing videos</h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">{list.map((v, i) => (
        <li key={v[2]}><button data-testid={`surf-video-${i}`} onClick={() => setOpen(v)}
          className="group flex w-full items-center gap-3 rounded-2xl border border-[#1E3A57] p-2 text-left transition-colors hover:border-[#FF4E45]/70 hover:bg-[#FF4E45]/10">
          <span className="relative h-12 w-20 shrink-0 overflow-hidden rounded-lg">
            <img src={`https://i.ytimg.com/vi/${v[2]}/mqdefault.jpg`} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110" />
            <span className="absolute inset-0 flex items-center justify-center bg-black/25"><span className="flex h-6 w-8 items-center justify-center rounded-md bg-[#FF0033]"><Play size={11} fill="#fff" stroke="#fff" /></span></span>
          </span>
          <span className="min-w-0"><span className="block truncate text-sm font-semibold text-white">{v[0]}</span><span className="block truncate font-mono text-[10px] text-[#8BA2B9]">{v[1]} · {v[4]}</span></span>
        </button></li>))}</ul>
      <p className="mt-3 text-[10px] text-[#577390]">videos play from YouTube and belong to their creators</p>
      {open && <VideoPopup v={{ id: open[2], title: open[3], author: open[4], label: `${open[0]} · ${open[1]}` }} onClose={() => setOpen(null)} />}
    </section>
  );
}

export interface PopupVideo { id: string; title: string; author: string; label?: string }

export function VideoPopup({ v, onClose }: { v: PopupVideo; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return createPortal(<div data-testid="surf-video-dialog" role="dialog" aria-modal="true" aria-label={v.title} onClick={() => onClose()}
        className="fixed inset-0 z-[3000] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm animate-[fadeIn_0.2s_ease]">
        <div onClick={(e) => e.stopPropagation()} className="w-full max-w-4xl rounded-2xl border border-[#1E3A57] bg-[#070F18] p-3 text-[#F0F9FF] sm:p-4">
          <div className="mb-2 flex items-start justify-between gap-3">
            <p className="text-sm font-semibold leading-snug">{v.title}</p>
            <button data-testid="surf-video-close" onClick={() => onClose()} aria-label="Close video" className="rounded-full p-1 text-[#8BA2B9] hover:bg-white/10 hover:text-white"><X size={18} /></button>
          </div>
          <div className="aspect-video w-full overflow-hidden rounded-xl bg-black">
            <iframe data-testid="surf-video-player" className="h-full w-full" src={`https://www.youtube.com/embed/${v.id}?autoplay=1&rel=0&playsinline=1`} title={v.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />
          </div>
          <p className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[#8BA2B9]">
            <span>{v.label ? `${v.label} · ` : ""}by {v.author}</span>
            <a data-testid="surf-video-youtube-link" href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[#7DD3FC] hover:underline">watch on YouTube <ExternalLink size={11} /></a>
          </p>
        </div>
      </div>, document.body);
}
