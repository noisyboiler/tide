import { useEffect, useState } from "react";
import { Navigation, Sunset } from "lucide-react";
import { api } from "../lib/api";
import { directionsUrl } from "../lib/directions";
import { localNowMinutes, openAt } from "../lib/openNow";

interface Spot { name: string; kind: string; lat: number; lon: number; km: number; website?: string | null; hours?: string | null; outdoor?: boolean }

export function SunsetDrinks({ slug, items, offset, town }: { slug: string; items: Spot[]; offset?: number; town: string }) {
  const [sunset, setSunset] = useState<string | null>(null);
  useEffect(() => { api<{ sunset?: string | null }>(`/beach-pages/${slug}/sun`).then((r) => setSunset(r.sunset || null)).catch(() => {}); }, [slug]);
  if (!sunset || offset == null) return null;
  const [h, m] = sunset.split(":").map(Number);
  const tomorrow = localNowMinutes(offset) > h * 60 + m + 20;
  const ranked = items
    .filter((p) => p.outdoor && ["pub", "bar", "café"].includes(p.kind))
    .map((p) => ({ p, open: openAt(p.hours, offset, sunset, tomorrow ? 1 : 0) }))
    .filter((x) => x.open !== false)
    .sort((a, b) => Number(b.open === true) - Number(a.open === true) || a.p.km - b.p.km);
  const pick = ranked[0];
  if (!pick) return null;
  const { p, open } = pick;
  const walk = Math.max(1, Math.round((p.km * 1.3) / 4.8 * 60));
  return (
    <div data-testid="sunset-drinks" className="mt-4 flex flex-wrap items-center gap-4 rounded-2xl border border-[#FB923C]/40 bg-gradient-to-r from-[#FB923C]/15 via-[#F472B6]/10 to-transparent p-4">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FB923C]/20"><Sunset size={18} className="text-[#FDBA74]" /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-mono text-[10px] uppercase tracking-[0.25em] text-[#FDBA74]">{tomorrow ? "sunset drinks tomorrow" : "sunset drinks tonight"}</span>
        <a href={p.website || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.name}, ${town}`)}`} target="_blank" rel="noreferrer" data-testid="sunset-drinks-name"
          className="block truncate font-display text-lg font-semibold hover:text-[#FED7AA]">{p.name}</a>
        <span className="block font-mono text-[11px] text-[#C9DCEC]">{p.kind} with outdoor seats · {walk} min walk · sunset {sunset}{open ? " · open then" : " · check it's open"}</span>
      </span>
      <a href={directionsUrl(p.lat, p.lon, p.name)} target="_blank" rel="noreferrer" data-testid="sunset-drinks-directions"
        className="flex items-center gap-1.5 rounded-full border border-[#FB923C]/50 px-3 py-1.5 font-mono text-[11px] text-[#FED7AA] transition-colors hover:bg-[#FB923C]/20"><Navigation size={12} /> directions</a>
    </div>
  );
}
