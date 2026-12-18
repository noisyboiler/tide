import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Minimize2, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { startSea, stopSea } from "../lib/seaSounds";

const SLIDE_MS = 5000;
const MUTE_KEY = "tide:slideshow-muted";

export interface Slide { url: string; title: string; credit?: string }

export function Lightbox({ slides, start, onClose }: { slides: Slide[]; start: number; onClose: () => void }) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(start);
  const lastWheel = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(() => localStorage.getItem(MUTE_KEY) === "1");
  const toggleMute = () => { localStorage.setItem(MUTE_KEY, muted ? "0" : "1"); setMuted(!muted); };

  useEffect(() => {
    if (playing && !muted) startSea();
    else stopSea();
  }, [playing, muted]);
  useEffect(() => stopSea, []);

  const go = (i: number, jump = false) => {
    const el = track.current;
    if (!el) return;
    const next = Math.max(0, Math.min(slides.length - 1, i));
    el.scrollTo({ left: next * el.clientWidth, behavior: jump ? "auto" : "smooth" });
  };

  useEffect(() => {
    const el = track.current;
    if (el) el.scrollLeft = start * el.clientWidth;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, [start]);

  useEffect(() => {
    if (!playing || slides.length < 2) return;
    const t = setTimeout(() => (index + 1 < slides.length ? go(index + 1) : go(0, true)), SLIDE_MS);
    return () => clearTimeout(t);
  }, [playing, index, slides.length]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") go(index + 1);
      if (e.key === "ArrowLeft") go(index - 1);
      if (e.key === " ") { e.preventDefault(); setPlaying((v) => !v); }
      if (e.key === "m") toggleMute();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const onScroll = () => {
    const el = track.current;
    if (el) setIndex(Math.round(el.scrollLeft / el.clientWidth));
  };
  const onWheel = (e: React.WheelEvent) => {
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || Date.now() - lastWheel.current < 450) return;
    lastWheel.current = Date.now();
    go(index + (e.deltaY > 0 ? 1 : -1));
  };

  const s = slides[index];
  const btn = "flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white backdrop-blur-md transition-colors hover:bg-black/80 disabled:opacity-30";
  return (
    <div data-testid="lightbox" role="dialog" aria-modal="true" aria-label="Photo viewer" className="fixed inset-0 z-[100] bg-black">
      <div ref={track} onScroll={onScroll} onWheel={onWheel} data-testid="lightbox-track"
        className="flex h-full w-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {slides.map((p, i) => (
          <figure key={`${p.url}-${i}`} className="flex h-full w-full shrink-0 snap-center items-center justify-center">
            <img src={p.url} alt={p.title} loading={Math.abs(i - start) < 2 ? "eager" : "lazy"} draggable={false}
              data-testid={`lightbox-image-${i}`} className={`max-h-full max-w-full select-none object-contain ${playing && i === index ? "lightbox-drift" : ""}`} />
          </figure>
        ))}
      </div>
      {playing && <span key={index} data-testid="lightbox-progress" className="lightbox-progress absolute inset-x-0 top-0 h-0.5 origin-left bg-[#38BDF8]" style={{ animationDuration: `${SLIDE_MS}ms` }} />}
      <div className="absolute right-4 top-4 flex items-center gap-2">
        {slides.length > 1 && (
          <>
            <button data-testid="lightbox-sound-btn" onClick={toggleMute} aria-label={muted ? "Turn sea sounds on" : "Mute sea sounds"} title={muted ? "sea sounds off" : "sea sounds on"}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white backdrop-blur-md transition-colors hover:bg-black/85">
              {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
            <button data-testid="lightbox-play-btn" onClick={() => setPlaying(!playing)} aria-label={playing ? "Pause slideshow" : "Play slideshow"} className="flex items-center gap-2 rounded-full border border-white/15 bg-black/55 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur-md transition-colors hover:bg-black/85">
              {playing ? <Pause size={15} /> : <Play size={15} />} {playing ? "pause" : "play"}
            </button>
          </>
        )}
        <button data-testid="lightbox-exit-btn" onClick={onClose} aria-label="Exit full screen" className="flex items-center gap-2 rounded-full border border-white/15 bg-black/55 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur-md transition-colors hover:bg-black/85">
          <Minimize2 size={15} /> exit full screen
        </button>
      </div>
      <p data-testid="lightbox-counter" className="absolute left-4 top-5 font-mono text-xs text-white/70">{index + 1} / {slides.length}</p>
      <button data-testid="lightbox-prev-btn" onClick={() => go(index - 1)} disabled={index === 0} aria-label="Previous photo" className={`${btn} absolute left-4 top-1/2 -translate-y-1/2`}><ChevronLeft size={22} /></button>
      <button data-testid="lightbox-next-btn" onClick={() => go(index + 1)} disabled={index === slides.length - 1} aria-label="Next photo" className={`${btn} absolute right-4 top-1/2 -translate-y-1/2`}><ChevronRight size={22} /></button>
      {s && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-6 pb-5 pt-16">
          <p data-testid="lightbox-title" className="text-sm font-semibold text-white">{s.title}</p>
          {s.credit && <p className="mt-0.5 font-mono text-[10px] text-white/60">{s.credit}</p>}
        </div>
      )}
    </div>
  );
}
