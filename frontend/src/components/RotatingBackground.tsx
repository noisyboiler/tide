import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Pause, Play, Shuffle } from "lucide-react";
import { API } from "../lib/api";
import { formatCoords, PhotoMap } from "./PhotoMap";

export interface Bg {
  url: string;
  title: string;
  artist: string;
  license: string;
  page: string;
  lat?: number;
  lon?: number;
  description?: string;
  region?: string;
  uploaded?: boolean;
}

const KEY = "tide-bg-index";
const PAUSE_KEY = "tide-bg-paused";
const ROTATE_MS = 20000;
const FIRST: Bg = {
  url: "https://images.unsplash.com/photo-1508624217470-5ef0f947d8be?auto=format&fit=crop&w=2000&q=80",
  title: "",
  artist: "",
  license: "",
  page: "",
};

let cache: Promise<Bg[]> | null = null;
export function loadBackgrounds(): Promise<Bg[]> {
  cache = cache || fetch(`${API}/backgrounds`).then((r) => r.json()).catch(() => { cache = null; return []; });
  return cache;
}

export const thumbOf = (url: string) => url.replace("/1920px-", "/330px-");

export function useBackgrounds() {
  const [list, setList] = useState<Bg[]>([]);
  const [index, setIndex] = useState(() => Number(localStorage.getItem(KEY) ?? -1));
  const [paused, setPaused] = useState(() => localStorage.getItem(PAUSE_KEY) === "1");

  useEffect(() => {
    loadBackgrounds().then(setList);
  }, []);

  const go = useCallback((i: number) => {
    setIndex(i);
    localStorage.setItem(KEY, String(i));
  }, []);

  const current = index >= 0 && list[index] ? list[index] : FIRST;
  const nextIndex = list.length ? (index + 1) % list.length : -1;

  useEffect(() => {
    if (nextIndex >= 0) new Image().src = list[nextIndex].url;
  }, [list, nextIndex]);

  const next = useCallback(() => nextIndex >= 0 && go(nextIndex), [go, nextIndex]);
  const shuffle = () => {
    if (list.length < 2) return;
    let i = index;
    while (i === index) i = Math.floor(Math.random() * list.length);
    go(i);
  };
  const togglePause = () => {
    localStorage.setItem(PAUSE_KEY, paused ? "0" : "1");
    setPaused(!paused);
  };

  // Restart the 20s timer after every change so manual taps get a full view too.
  useEffect(() => {
    if (paused || !list.length) return;
    const t = setTimeout(next, ROTATE_MS);
    return () => clearTimeout(t);
  }, [paused, list.length, index, next]);

  return { current, next, shuffle, paused, togglePause, position: index + 1, total: list.length };
}

export function RotatingBackground({ bg }: { bg: Bg }) {
  const [shown, setShown] = useState(bg);
  const [prev, setPrev] = useState<Bg | null>(null);

  useEffect(() => {
    if (bg.url === shown.url) return;
    const img = new Image();
    img.onload = () => {
      setPrev(shown);
      setShown(bg);
    };
    img.src = bg.url;
  }, [bg, shown]);

  return (
    <>
      {prev && <img key={prev.url} src={prev.url} alt="" className="absolute inset-0 h-full w-full object-cover opacity-45" />}
      <img key={shown.url} src={shown.url} alt="" data-testid="landing-background" onAnimationEnd={() => setPrev(null)}
        className="absolute inset-0 h-full w-full object-cover opacity-45 tide-drift bg-crossfade" />
    </>
  );
}

const roundBtn = "flex h-11 w-11 items-center justify-center rounded-full border border-[#F0F9FF]/25 bg-[#070F18]/50 text-[#F0F9FF] backdrop-blur-md transition-colors hover:border-[#38BDF8] hover:text-[#38BDF8] disabled:opacity-40";

interface Controls {
  onNext: () => void;
  onShuffle: () => void;
  onTogglePause: () => void;
  paused: boolean;
  bg: Bg;
  position: number;
  total: number;
}

export function NextViewButton({ onNext, onShuffle, onTogglePause, paused, bg, position, total }: Controls) {
  return (
    <div className="fixed bottom-6 right-6 z-20 flex flex-col items-end gap-2 sm:bottom-8 sm:right-10">
      <div className="flex items-end gap-3">
      {bg.page && (
        <div className="hidden w-36 sm:block" title={bg.title}>
          <PhotoMap lat={bg.lat} lon={bg.lon} testId="landing-photo-map" />
        </div>
      )}
      <div className="flex items-center gap-2">
        <button data-testid="pause-background-btn" onClick={onTogglePause} disabled={!total} className={roundBtn}
          aria-label={paused ? "Resume changing the view every 20 seconds" : "Pause the changing views"} title={paused ? "resume auto-rotate" : "pause auto-rotate"}>
          {paused ? <Play size={17} /> : <Pause size={17} />}
        </button>
        <button data-testid="shuffle-background-btn" onClick={onShuffle} disabled={total < 2} className={roundBtn} aria-label="Jump to a random coastal view" title="shuffle">
          <Shuffle size={17} />
        </button>
        <button data-testid="next-background-btn" onClick={onNext} disabled={!total} aria-label="Show the next coastal view" title="next view"
          className="tide-btn flex h-12 w-12 items-center justify-center rounded-full bg-[#38BDF8] text-[#070F18] shadow-[0_0_24px_rgba(56,189,248,0.35)] hover:bg-[#7DD3FC] disabled:opacity-40">
          <span className="nudge-right flex"><ArrowRight size={22} strokeWidth={2.5} /></span>
        </button>
      </div>
      </div>
      {total > 0 && (
        <p className="max-w-[420px] truncate text-right font-mono text-[10px] text-[#8BA2B9]" data-testid="background-credit">
          {bg.page ? (
            <a href={bg.page} target="_blank" rel="noreferrer" className="hover:text-[#F0F9FF]" title={bg.title}>
              {typeof bg.lat === "number" && typeof bg.lon === "number" && <span data-testid="landing-photo-coords">{formatCoords(bg.lat, bg.lon)} · </span>}
              {bg.artist} · {bg.license} · {position}/{total}{paused ? " · paused" : ""}
            </a>
          ) : (
            `${total} coastal views${paused ? " · paused" : " · changes every 20s"}`
          )}
        </p>
      )}
    </div>
  );
}
