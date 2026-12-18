import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, LifeBuoy } from "lucide-react";
import { api } from "../lib/api";

interface Calmer { slug: string; name: string; area: string; km: number; wave_height: number; water_temp?: number | null; rating: string }

export function CalmerNearby({ slug, onPick }: { slug: string; onPick?: () => void }) {
  const [c, setC] = useState<Calmer | null | undefined | "error">(undefined);
  useEffect(() => {
    let live = true;
    setC(undefined);
    api<{ beach: Calmer | null }>(`/beach-pages/${slug}/calmer`).then((r) => live && setC(r.beach)).catch(() => live && setC("error"));
    return () => { live = false; };
  }, [slug]);
  if (c === undefined) return <p data-testid="calmer-nearby-loading" className="mt-3 font-mono text-[11px] text-[#8BA2B9]">looking for a calmer beach nearby…</p>;
  if (c === "error") return <p data-testid="calmer-nearby-error" className="mt-3 font-mono text-[11px] text-[#8BA2B9]">couldn't check nearby beaches right now · stay out of the water and check local signs</p>;
  if (!c) return <p data-testid="calmer-nearby-none" className="mt-3 font-mono text-[11px] text-[#8BA2B9]">no calmer beach within 40 km right now · best to stay out of the water</p>;
  return (
    <Link to={`/beach/${c.slug}`} onClick={onPick} data-testid="calmer-nearby"
      className="tide-rise group mt-3 flex max-w-md items-center gap-3 rounded-2xl border border-[#34D399]/50 bg-[#070F18]/70 px-4 py-3 backdrop-blur-md transition-colors hover:border-[#34D399]">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#34D399]/15"><LifeBuoy size={17} className="text-[#6EE7B7]" /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-mono text-[10px] uppercase tracking-[0.22em] text-[#6EE7B7]">calmer nearby</span>
        <span data-testid="calmer-nearby-name" className="block truncate font-display font-semibold text-[#F0F9FF] group-hover:text-[#A7F3D0]">{c.name}</span>
        <span className="block font-mono text-[11px] text-[#C9DCEC]">{c.km.toFixed(0)} km away · {c.rating} · waves {c.wave_height.toFixed(1)} m{c.water_temp != null ? ` · sea ${Math.round(c.water_temp)}°C` : ""}</span>
      </span>
      <ArrowRight size={15} className="shrink-0 text-[#6EE7B7] transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}
