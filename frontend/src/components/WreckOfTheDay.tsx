import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Anchor } from "lucide-react";
import { api } from "../lib/api";
import { googleMapsUrl } from "../lib/maps";
import { DiveCentre } from "../lib/dive";
import { DiveInfo } from "./DiveInfo";

interface Wreck { name: string | null; lat?: number; lon?: number; dive_centre?: DiveCentre | null; sunk?: string | null; depth?: string | null; story?: { summary: string; url: string | null }; beach?: { slug: string; name: string; km: number } | null }

export function WreckOfTheDay({ className = "" }: { className?: string }) {
  const [w, setW] = useState<Wreck | null>(null);
  useEffect(() => { api<Wreck>("/wreck-of-the-day").then(setW).catch(() => {}); }, []);
  if (!w?.name || !w.story) return null;
  const year = w.sunk?.match(/\d{4}/)?.[0];
  return (
    <section data-testid="wreck-of-the-day" className={`${className} rounded-3xl border border-[#94A3B8]/30 bg-[#070F18]/60 p-4 backdrop-blur-md`}>
      <h2 className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#CBD5E1]"><Anchor size={12} /> shipwreck of the day</h2>
      <div className="mt-2 flex gap-4">
        {year && <span className="font-display text-3xl font-bold leading-none text-[#CBD5E1]">{year}</span>}
        <div className="min-w-0">
          <p data-testid="wreck-of-the-day-name" className="font-display text-lg font-semibold leading-snug">{w.name}</p>
          <p className="mt-1 text-sm text-[#C9DCEC]">{w.story.summary}</p>
          <DiveInfo depth={w.depth} centre={w.dive_centre} testId="wreck-of-the-day-dive" />
          <p className="mt-2 flex flex-wrap gap-x-4 font-mono text-[11px]">
            {w.beach && <Link to={`/beach/${w.beach.slug}`} data-testid="wreck-of-the-day-beach" className="text-[#7DD3FC] hover:underline">{w.beach.km} km from {w.beach.name} →</Link>}
            {w.story.url && <a href={w.story.url} target="_blank" rel="noreferrer" data-testid="wreck-of-the-day-source" className="text-[#8BA2B9] hover:text-white">Wikipedia, CC BY-SA 4.0</a>}
            {w.lat != null && w.lon != null && <a href={googleMapsUrl(w.lat, w.lon)} target="_blank" rel="noreferrer" data-testid="wreck-of-the-day-google-maps" className="text-[#86EFAC] hover:underline">Google Maps</a>}
            <Link to="/map" data-testid="wreck-of-the-day-map" className="text-[#CBD5E1] hover:underline">wreck map</Link>
          </p>
        </div>
      </div>
    </section>
  );
}
