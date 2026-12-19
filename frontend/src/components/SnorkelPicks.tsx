import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Fish } from "lucide-react";
import { api, mediaUrl } from "../lib/api";

interface Pick { slug: string; name: string; area: string; photo: string; water_temp: number; wave_height: number; reef: string }

const clean = (n: string) => n.replace(/^(пляж|plage|playa|praia|spiaggia)\s+/i, "");

function PickCard({ p, i }: { p: Pick; i: number }) {
  return (
    <Link to={`/beach/${p.slug}`} data-testid={`snorkel-pick-${i}`} className="group relative block aspect-[4/3] overflow-hidden rounded-2xl border border-[#2DD4BF]/25">
      <img src={mediaUrl(p.photo)} alt={p.name} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-110" />
      <span className="absolute inset-0 bg-gradient-to-t from-[#04121A] via-[#04121A]/40 to-transparent" />
      <span className="absolute inset-x-0 bottom-0 p-3">
        <span className="block font-mono text-[9px] uppercase tracking-[0.2em] text-[#5EEAD4]">{p.reef}</span>
        <span className="block truncate text-sm font-semibold">{clean(p.name)}</span>
        <span className="block font-mono text-[10px] text-[#CCFBF1]">sea {Math.round(p.water_temp)}° · waves {p.wave_height.toFixed(1)} m</span>
      </span>
    </Link>
  );
}

export function SnorkelPicks({ className = "" }: { className?: string }) {
  const [items, setItems] = useState<Pick[]>([]);
  useEffect(() => { api<{ items: Pick[] }>("/snorkel-picks").then((r) => setItems(r.items)).catch(() => {}); }, []);
  if (!items.length) return null;
  return (
    <section data-testid="snorkel-picks" className={`${className} rounded-3xl border border-[#2DD4BF]/25 bg-[#070F18]/60 p-4 backdrop-blur-md`}>
      <h2 className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.25em] text-[#5EEAD4]"><Fish size={12} /> snorkelling today</h2>
      <p className="mt-1 text-xs text-[#8BA2B9]">calm, warm water right now in famous reef areas around the world</p>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">{items.map((p, i) => <PickCard key={p.slug} p={p} i={i} />)}</div>
      <p className="mt-2 text-[9px] text-[#577390]">from live sea forecasts. visibility and currents aren't measured, ask local dive shops and never snorkel alone</p>
    </section>
  );
}
