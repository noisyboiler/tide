import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, RefreshCw, Sparkles, TreePalm } from "lucide-react";
import { api, mediaUrl } from "../lib/api";
import { TideCurve } from "./TideCurve";
import { BestSwimTime } from "./BestSwimTime";
import { tidyTitle } from "./PhotoInfoCard";
import { FocusPlace } from "../lib/focusPlace";

interface DayBeach { slug: string; name: string; area: string; lat: number; lon: number; photo: { url: string; title: string; artist?: string; license?: string } | null }

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function BeachOfTheDay({ className = "", picked }: { className?: string; picked?: FocusPlace | null }) {
  const [daily, setB] = useState<DayBeach | null>(null);
  const searched: DayBeach | null = picked?.slug
    ? { slug: picked.slug, name: picked.name, area: picked.area, lat: picked.lat, lon: picked.lon, photo: picked.photo ? { url: picked.photo, title: picked.name } : null } : null;
  const b = searched || daily;
  useEffect(() => { api<{ beach: DayBeach | null }>(`/beach-of-the-day?day=${today()}`).then((r) => setB(r.beach)).catch(() => {}); }, []);
  const [busy, setBusy] = useState(false);
  const another = () => {
    if (!b || busy) return;
    setBusy(true);
    api<{ beach: DayBeach | null }>(`/beach-of-the-day/another?exclude=${encodeURIComponent(b.slug)}`)
      .then((r) => r.beach && setB(r.beach)).catch(() => {}).finally(() => setBusy(false));
  };
  if (!b) return null;
  return (
    <section key={b.slug} data-testid="beach-of-the-day" className={`tide-rise flex max-w-xl overflow-hidden rounded-2xl border border-[#1E3A57]/80 bg-[#0B1724]/80 backdrop-blur-md ${className}`}>
      <Link to={`/beach/${b.slug}`} data-testid="beach-of-the-day-photo" className="relative hidden w-44 shrink-0 overflow-hidden sm:block" aria-label={`${b.name} beach page`}>
        {b.photo
          ? <img src={mediaUrl(b.photo.url)} alt={tidyTitle(b.photo.title)} className="h-full w-full object-cover transition-transform duration-700 hover:scale-105" />
          : <span className="flex h-full w-full items-center justify-center bg-[#102235]"><TreePalm size={28} className="text-[#38BDF8]" /></span>}
      </Link>
      <div className="min-w-0 flex-1 p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#FF6B6B]"><Sparkles size={11} /> {searched ? "your search" : "beach of the day"}</p>
          {!searched && <button data-testid="beach-of-the-day-refresh" onClick={another} disabled={busy} aria-label="Show another beach" title="show another beach"
            className="-m-1 flex items-center gap-1 rounded-full p-1.5 font-mono text-[10px] text-[#8BA2B9] transition-colors hover:bg-[#102235] hover:text-[#7DD3FC] disabled:opacity-60">
            <RefreshCw size={12} className={busy ? "animate-spin" : ""} /> another
          </button>}
        </div>
        <Link to={`/beach/${b.slug}`} data-testid="beach-of-the-day-link" className="group mt-1 flex items-center gap-1.5 font-display text-lg font-semibold leading-tight hover:text-[#7DD3FC]">
          <span className="truncate">{b.name}</span><ArrowRight size={15} className="shrink-0 text-[#7DD3FC] transition-transform group-hover:translate-x-0.5" />
        </Link>
        <p className="truncate text-[11px] text-[#8BA2B9]">{b.area}</p>
        <TideCurve lat={b.lat} lon={b.lon} testId="beach-of-the-day-tides" className="mt-2 text-[#C9DCEC]" />
        <BestSwimTime lat={b.lat} lon={b.lon} testId="beach-of-the-day-swim" className="mt-1.5 text-[#C9DCEC]" />
      </div>
    </section>
  );
}
