import { useCallback, useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { API } from "../lib/api";
import { formatCoords } from "./PhotoMap";
import { PhotoInfoCard } from "./PhotoInfoCard";
import { TideCurve } from "./TideCurve";
import { FocusMap } from "./FocusMap";
import { Dismissible } from "./Dismissible";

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

export function useBackgrounds(hold = false) {
  const [list, setList] = useState<Bg[]>([]);
  const [index, setIndex] = useState(() => Number(localStorage.getItem(KEY) ?? -1));
  const [paused, setPaused] = useState(false);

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
  const goTo = useCallback((url: string) => {
    const i = list.findIndex((b) => b.url === url);
    if (i >= 0) go(i);
  }, [go, list]);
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
    if (paused || hold || !list.length) return;
    const t = setTimeout(next, ROTATE_MS);
    return () => clearTimeout(t);
  }, [paused, hold, list.length, index, next]);

  return { current, next, goTo, shuffle, paused, togglePause, position: index + 1, total: list.length };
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

interface Controls {
  onNext: () => void;
  bg: Bg;
  total: number;
}

export function NextViewButton({ onNext, bg, total }: Controls) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 240);
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <div className={`fixed bottom-4 right-4 z-20 flex flex-col items-end gap-2 transition-opacity duration-300 sm:bottom-8 sm:right-10 sm:opacity-100 ${scrolled ? "pointer-events-none opacity-0 sm:pointer-events-auto" : ""}`}>
      <div className="flex items-end gap-3">
        <FocusMap className="hidden sm:block" tideClassName="w-36">
        {bg.page && (
          <Dismissible id="landing-scene-map" label="the map and tides" className="hidden w-36 sm:block">
            <PhotoInfoCard key={bg.url} bg={bg} />
            <TideCurve lat={bg.lat} lon={bg.lon} testId="landing-tides" moon
              className="mt-1.5 rounded-lg bg-[#070F18]/55 px-2 py-1.5 text-[#C9DCEC] backdrop-blur-md" />
          </Dismissible>
        )}
        </FocusMap>
      <button data-testid="next-background-btn" onClick={onNext} disabled={!total} aria-label="Show the next coastal view" title="next view"
        className="tide-btn cursor-tide-logo flex h-11 w-11 items-center sm:h-12 sm:w-12 justify-center rounded-full bg-[#38BDF8] text-[#070F18] shadow-[0_0_24px_rgba(56,189,248,0.35)] hover:bg-[#7DD3FC] disabled:opacity-40">
        <span className="nudge-right flex"><ArrowRight size={22} strokeWidth={2.5} /></span>
      </button>
      </div>
      {bg.page && (
        <a href={bg.page} target="_blank" rel="noreferrer" title={bg.title} data-testid="background-credit"
          className="max-w-[300px] truncate text-right font-mono text-[10px] text-[#8BA2B9]/80 opacity-30 transition-opacity duration-300 hover:text-[#F0F9FF] hover:opacity-100 focus-visible:opacity-100">
          photo: {bg.artist} · {bg.license}{typeof bg.lat === "number" && typeof bg.lon === "number" ? ` · ${formatCoords(bg.lat, bg.lon)}` : ""}
        </a>
      )}
    </div>
  );
}
