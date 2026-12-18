import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { API } from "../lib/api";

interface Bg {
  url: string;
  title: string;
  artist: string;
  license: string;
  page: string;
}

const KEY = "tide-bg-index";
const FIRST: Bg = {
  url: "https://images.unsplash.com/photo-1508624217470-5ef0f947d8be?auto=format&fit=crop&w=2000&q=80",
  title: "",
  artist: "",
  license: "",
  page: "",
};

export function useBackgrounds() {
  const [list, setList] = useState<Bg[]>([]);
  const [index, setIndex] = useState(() => Number(localStorage.getItem(KEY) ?? -1));

  useEffect(() => {
    fetch(`${API}/backgrounds`).then((r) => r.json()).then(setList).catch(() => setList([]));
  }, []);

  const current = index >= 0 && list[index] ? list[index] : FIRST;
  const nextIndex = list.length ? (index + 1) % list.length : -1;

  useEffect(() => {
    if (nextIndex >= 0) new Image().src = list[nextIndex].url;
  }, [list, nextIndex]);

  const next = () => {
    if (nextIndex < 0) return;
    setIndex(nextIndex);
    localStorage.setItem(KEY, String(nextIndex));
  };
  return { current, next, position: index + 1, total: list.length };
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

export function NextViewButton({ onNext, bg, position, total }: { onNext: () => void; bg: Bg; position: number; total: number }) {
  return (
    <div className="fixed bottom-6 right-6 z-20 flex flex-col items-end gap-2 sm:bottom-8 sm:right-10">
      <button data-testid="next-background-btn" onClick={onNext} disabled={!total} aria-label="Show the next coastal view"
        className="tide-btn group flex items-center gap-3 rounded-full border border-[#F0F9FF]/25 bg-[#070F18]/50 py-2.5 pl-5 pr-2.5 text-sm text-[#F0F9FF] backdrop-blur-md hover:border-[#38BDF8] disabled:opacity-40">
        next view
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#38BDF8] text-[#070F18] nudge-right">
          <ArrowRight size={18} strokeWidth={2.5} />
        </span>
      </button>
      {total > 0 && (
        <p className="max-w-[280px] truncate text-right font-mono text-[10px] text-[#8BA2B9]" data-testid="background-credit">
          {bg.page ? (
            <a href={bg.page} target="_blank" rel="noreferrer" className="hover:text-[#F0F9FF]" title={bg.title}>
              {bg.artist} · {bg.license} · {position}/{total}
            </a>
          ) : (
            `tap for ${total} coastal views`
          )}
        </p>
      )}
    </div>
  );
}
