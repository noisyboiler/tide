import { useEffect, useState } from "react";
import { Check, Shuffle } from "lucide-react";
import { Bg, loadBackgrounds, thumbOf } from "./RotatingBackground";

const STEP = 36;

export function CoastalCoverPicker({ selected, onPick }: { selected?: string; onPick: (url: string) => void }) {
  const [list, setList] = useState<Bg[]>([]);
  const [count, setCount] = useState(STEP);

  useEffect(() => {
    loadBackgrounds().then(setList);
  }, []);

  if (!list.length) return <p className="py-6 text-center text-xs text-[#577390]">Loading coastal photos…</p>;
  return (
    <div data-testid="coastal-cover-picker">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs text-[#8BA2B9]">{list.length} coastal photos from Wikimedia Commons</p>
        <button type="button" data-testid="coastal-cover-random-btn" onClick={() => onPick(list[Math.floor(Math.random() * list.length)].url)}
          className="flex items-center gap-1.5 rounded-full border border-[#1E3A57] px-3 py-1 text-xs font-semibold text-[#38BDF8] hover:border-[#38BDF8]">
          <Shuffle size={13} /> Surprise me
        </button>
      </div>
      <div className="grid max-h-64 grid-cols-3 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-4">
        {list.slice(0, count).map((b, i) => (
          <button type="button" key={b.url} data-testid={`coastal-cover-option-${i}`} onClick={() => onPick(b.url)} title={`${b.title} · ${b.artist}`}
            className={`relative aspect-[3/2] overflow-hidden rounded-md border-2 transition ${selected === b.url ? "border-[#38BDF8]" : "border-transparent hover:border-[#1E3A57]"}`}>
            <img src={thumbOf(b.url)} alt={b.title} loading="lazy" className="h-full w-full object-cover" />
            {selected === b.url && <span className="absolute right-1 top-1 rounded-full bg-[#38BDF8] p-0.5 text-[#070F18]"><Check size={12} /></span>}
          </button>
        ))}
        {count < list.length && (
          <button type="button" data-testid="coastal-cover-more-btn" onClick={() => setCount((c) => c + STEP)}
            className="col-span-full rounded-md py-2 text-xs font-semibold text-[#38BDF8] hover:bg-[#102235]">
            Show more ({list.length - count} left)
          </button>
        )}
      </div>
    </div>
  );
}
