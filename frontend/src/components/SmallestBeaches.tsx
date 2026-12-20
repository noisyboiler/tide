import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Minimize2 } from "lucide-react";
import { api, mediaUrl } from "../lib/api";

const TINY: [string, string, string][] = [
  ["playa-de-gulpiyuri-naves", "Gulpiyuri, Spain", "about 40 m of sand in a meadow, 100 m from the sea. tides flow in through a rock tunnel"],
  ["playa-del-amor-parc-national-islas-marietas", "Playa del Amor, Islas Marietas, Mexico", "a small sandy beach inside a collapsed crater, reached by swimming through a short sea tunnel"],
  ["benagil-portugal", "Benagil sea cave, Portugal", "a pocket of sand under a cave dome lit through a hole in the roof, reached from the sea"],
];

function Tiny({ slug, name, what, i }: { slug: string; name: string; what: string; i: number }) {
  const [photo, setPhoto] = useState<string | null>(null);
  useEffect(() => { api<{ photos: { url: string }[] }>(`/beach-pages/${slug}`).then((r) => setPhoto(r.photos?.[0]?.url || null)).catch(() => {}); }, [slug]);
  return (
    <li>
      <Link to={`/beach/${slug}`} data-testid={`smallest-beach-${i}`} className="group flex items-start gap-3 rounded-xl p-1.5 transition-colors hover:bg-[#0B1724]">
        {photo ? <img src={mediaUrl(photo)} alt={name} loading="lazy" className="h-14 w-20 shrink-0 rounded-lg object-cover" /> : <span className="h-14 w-20 shrink-0 rounded-lg bg-gradient-to-b from-[#C8B48A]/40 to-[#155E75]" />}
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold group-hover:text-[#FDE68A]">{name}</span>
          <span className="block text-[11px] leading-snug text-[#C9DCEC]">{what}</span>
        </span>
      </Link>
    </li>
  );
}

export function SmallestBeaches({ className = "" }: { className?: string }) {
  return (
    <section data-testid="smallest-beaches" className={`${className} rounded-3xl border border-[#FCD34D]/25 bg-[#070F18]/60 p-4 backdrop-blur-md`}>
      <h2 className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#FCD34D]"><Minimize2 size={12} /> smallest beaches in the world</h2>
      <p className="mt-1 text-xs text-[#8BA2B9]">tiny beaches often called the world's smallest, each with sea water and a tide</p>
      <ul className="mt-3 space-y-1">{TINY.map(([slug, name, what], i) => <Tiny key={slug} slug={slug} name={name} what={what} i={i} />)}</ul>
    </section>
  );
}
