import { useEffect, useRef, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { ChevronLeft, ChevronRight, Loader2, MapPin, Pin, Search, X } from "lucide-react";
import { useTideSpots } from "../lib/tideSpots";
import { api } from "../lib/api";
import { Tides, tidesFor } from "../lib/tides";
import { TideCurve } from "./TideCurve";

interface Place { name: string; area: string; lat: number; lon: number }

const dayLabel = (iso: string, i: number) =>
  i === 0 ? "today" : i === 1 ? "tomorrow" : new Date(`${iso}T12:00:00`).toLocaleDateString([], { weekday: "short", day: "numeric" }).toLowerCase();

function PlaceTides({ place }: { place: Place }) {
  const [day, setDay] = useState(0);
  const [tides, setTides] = useState<Tides | null | undefined>(undefined);
  const [dates, setDates] = useState<string[]>([]);
  const touchX = useRef<number | null>(null);
  const { isPinned, toggle } = useTideSpots();
  const pinned = isPinned(place);

  useEffect(() => {
    setDay(0);
  }, [place]);
  useEffect(() => {
    setTides(undefined);
    tidesFor(place.lat, place.lon, day).then((t) => {
      setTides(t);
      if (t?.dates?.length) setDates(t.dates);
    });
  }, [place, day]);
  const max = Math.max(0, dates.length - 1);
  const go = (d: number) => setDay(Math.min(max, Math.max(0, d)));

  return (
    <div data-testid="tide-search-result" className="mt-3"
      onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => {
        if (touchX.current === null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        if (Math.abs(dx) > 40) go(day + (dx < 0 ? 1 : -1));
        touchX.current = null;
      }}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-display text-base font-bold leading-snug">{place.name}</p>
          <p className="text-xs text-[#8BA2B9]">{place.area}</p>
        </div>
        <button data-testid="tide-spot-pin-btn" data-pinned={pinned} onClick={() => toggle(place)} aria-label={pinned ? "Unpin this tide spot" : "Pin this tide spot"} title={pinned ? "unpin" : "pin to your tide spots"}
          className={`shrink-0 rounded-full p-1.5 transition-colors hover:bg-[#102235] ${pinned ? "text-[#FBBF24]" : "text-[#577390]"}`}>
          <Pin size={15} className={pinned ? "fill-[#FBBF24]" : ""} />
        </button>
      </div>
      {tides !== null && (tides === undefined || tides.levels.length >= 6) && dates.length > 1 && (
        <div className="mb-2 mt-2.5 flex items-center gap-1">
          <button data-testid="tide-day-prev-btn" onClick={() => go(day - 1)} disabled={day === 0} aria-label="Previous day" className="rounded-full p-1 text-[#7DD3FC] disabled:opacity-30"><ChevronLeft size={14} /></button>
          <div className="flex flex-1 gap-1 overflow-x-auto">
            {dates.map((d, i) => (
              <button key={d} data-testid={`tide-day-${i}`} onClick={() => setDay(i)}
                className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] transition-colors ${i === day ? "bg-[#38BDF8] text-[#070F18]" : "bg-[#102235] text-[#8BA2B9] hover:text-white"}`}>
                {dayLabel(d, i)}
              </button>
            ))}
          </div>
          <button data-testid="tide-day-next-btn" onClick={() => go(day + 1)} disabled={day >= max} aria-label="Next day" className="rounded-full p-1 text-[#7DD3FC] disabled:opacity-30"><ChevronRight size={14} /></button>
        </div>
      )}
      {tides === undefined ? <p className="mt-2 text-xs text-[#8BA2B9]">reading the sea…</p>
        : !tides || tides.levels.length < 6 ? <p data-testid="tide-search-no-tides" className="mt-2 text-xs text-[#8BA2B9]">no tides here, this spot is too far from the sea</p>
        : <TideCurve key={day} lat={place.lat} lon={place.lon} day={day} label={dates[day] ? `tides ${dayLabel(dates[day], day)}` : "tides"} moon testId="tide-search-curve" className="text-[#C9DCEC]" />}
    </div>
  );
}

function PinnedSpots({ onPick }: { onPick: (p: Place) => void }) {
  const { spots } = useTideSpots();
  if (!spots.length) return <p className="mt-3 px-1 text-[11px] text-[#577390]">pin a place to keep its tides one tap away</p>;
  return (
    <div data-testid="tide-spots" className="mt-3">
      <p className="mb-1.5 px-1 font-mono text-[9px] uppercase tracking-[0.2em] text-[#577390]">your tide spots</p>
      <div className="flex flex-wrap gap-1.5">
        {spots.map((p, i) => (
          <button key={`${p.lat},${p.lon}`} data-testid={`tide-spot-${i}`} onClick={() => onPick(p)}
            className="flex items-center gap-1 rounded-full border border-[#1E3A57] bg-[#102235]/60 px-2.5 py-1 text-xs hover:border-[#38BDF8]">
            <Pin size={10} className="fill-[#FBBF24] text-[#FBBF24]" /> {p.name}
          </button>
        ))}
      </div>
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
          {!picked && !results && !q.trim() && <PinnedSpots onPick={setPicked} />}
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
