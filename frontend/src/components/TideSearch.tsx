import { useEffect, useRef, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { Loader2, MapPin, Search, X } from "lucide-react";
import { api } from "../lib/api";
import { Tides, tidesFor } from "../lib/tides";
import { TideCurve } from "./TideCurve";

interface Place { name: string; area: string; lat: number; lon: number }

function PlaceTides({ place }: { place: Place }) {
  const [tides, setTides] = useState<Tides | null | undefined>(undefined);
  useEffect(() => {
    setTides(undefined);
    tidesFor(place.lat, place.lon).then(setTides);
  }, [place]);
  return (
    <div data-testid="tide-search-result" className="mt-3">
      <p className="font-display text-base font-bold leading-snug">{place.name}</p>
      <p className="mb-2 text-xs text-[#8BA2B9]">{place.area}</p>
      {tides === undefined ? <p className="text-xs text-[#8BA2B9]">reading the sea…</p>
        : !tides || tides.levels.length < 6 ? <p data-testid="tide-search-no-tides" className="text-xs text-[#8BA2B9]">no tides here, this spot is too far from the sea</p>
        : <TideCurve lat={place.lat} lon={place.lon} label="today's tides" moon testId="tide-search-curve" className="text-[#C9DCEC]" />}
    </div>
  );
}

export function TideSearch({ align = "end" }: { align?: "start" | "end" }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Place[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<Place | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    clearTimeout(timer.current);
    setResults(null);
    if (q.trim().length < 2) return;
    timer.current = setTimeout(() => {
      setBusy(true);
      api<Place[]>(`/places?q=${encodeURIComponent(q.trim())}`).then(setResults).catch(() => setResults([])).finally(() => setBusy(false));
    }, 350);
    return () => clearTimeout(timer.current);
  }, [q]);

  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button data-testid="tide-search-btn" aria-label="Search tide times"
          className="tide-btn flex h-12 items-center gap-1.5 rounded-full border border-[#7DD3FC]/30 bg-[#070F18]/55 px-4 text-xs font-semibold text-[#E0F2FE] backdrop-blur-md transition-colors hover:bg-[#070F18]/80">
          <Search size={14} className="text-[#7DD3FC]" /> tide times
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content side="top" align={align} sideOffset={10} data-testid="tide-search-card"
          className="tide-pop z-50 w-80 rounded-2xl border border-[#1E3A57] bg-[#0B1724]/95 p-4 text-[#F0F9FF] shadow-2xl backdrop-blur-xl">
          <label className="flex items-center gap-2 rounded-full border border-[#1E3A57] bg-[#070F18] px-3 py-2 focus-within:border-[#38BDF8]">
            <Search size={14} className="text-[#577390]" />
            <input data-testid="tide-search-input" value={q} onChange={(e) => { setQ(e.target.value); setPicked(null); }} autoFocus
              placeholder="search a beach, harbour or town" className="w-full bg-transparent text-sm outline-none placeholder:text-[#577390]" />
            {busy ? <Loader2 size={14} className="animate-spin text-[#577390]" />
              : q && <button data-testid="tide-search-clear-btn" onClick={() => { setQ(""); setPicked(null); }} aria-label="Clear search"><X size={14} className="text-[#577390]" /></button>}
          </label>
          {picked ? <PlaceTides place={picked} /> : results && (
            <ul data-testid="tide-search-results" className="mt-2 max-h-64 space-y-0.5 overflow-y-auto">
              {results.length === 0 && <li className="px-2 py-2 text-xs text-[#8BA2B9]">no places found</li>}
              {results.map((p, i) => (
                <li key={`${p.lat},${p.lon}`}>
                  <button data-testid={`tide-search-place-${i}`} onClick={() => setPicked(p)} className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-[#102235]">
                    <MapPin size={13} className="mt-0.5 shrink-0 text-[#38BDF8]" />
                    <span><span className="block text-sm">{p.name}</span><span className="block text-[11px] text-[#8BA2B9]">{p.area}</span></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 border-t border-[#1E3A57] pt-2 font-mono text-[9px] text-[#577390]">places & tides: Open-Meteo</p>
          <Popover.Arrow className="fill-[#1E3A57]" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
