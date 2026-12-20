import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Sparkles } from "lucide-react";
import { api, mediaUrl } from "../lib/api";

const BEST: [string, string, string][] = [
  ["anse-source-d-argent-l-union", "Anse Source d'Argent", "La Digue, Seychelles"],
  ["whitehaven-beach-queensland", "Whitehaven Beach", "Whitsundays, Australia"],
  ["praia-do-sancho-fernando-de-noronha", "Baía do Sancho", "Fernando de Noronha, Brazil"],
  ["navagio-beach-elaties-municipal-unit", "Navagio", "Zakynthos, Greece"],
  ["rabbit-beach-lampedusa-e-linosa", "Rabbit Beach", "Lampedusa, Italy"],
  ["elafonisi-beach-greece", "Elafonisi", "Crete, Greece"],
  ["praia-da-marinha-lagoa", "Praia da Marinha", "Algarve, Portugal"],
  ["railay-beach-ao-nang", "Railay Beach", "Krabi, Thailand"],
  ["matira-beach-anau", "Matira Beach", "Bora Bora, French Polynesia"],
  ["lucky-bay-beach-esperance", "Lucky Bay", "Esperance, Australia"],
];

function Pick({ slug, name, where, i }: { slug: string; name: string; where: string; i: number }) {
  const [photo, setPhoto] = useState<string | null>(null);
  useEffect(() => { api<{ photos: { url: string }[] }>(`/beach-pages/${slug}`).then((r) => setPhoto(r.photos?.[0]?.url || null)).catch(() => {}); }, [slug]);
  return (
    <li>
      <Link to={`/beach/${slug}`} data-testid={`beautiful-beach-${i}`} className="group relative block aspect-[4/3] overflow-hidden rounded-2xl bg-gradient-to-b from-[#0E3A5C] to-[#155E75]">
        {photo && <img src={mediaUrl(photo)} alt={`${name}, ${where}`} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />}
        <span className="absolute inset-0 bg-gradient-to-t from-[#070F18]/90 via-transparent to-transparent" />
        <span className="absolute inset-x-0 bottom-0 p-2.5">
          <span className="block text-xs font-semibold leading-tight group-hover:text-[#A7F3D0] sm:text-sm">{name}</span>
          <span className="block truncate font-mono text-[10px] text-[#C9DCEC]">{where}</span>
        </span>
      </Link>
    </li>
  );
}

export function BeautifulBeaches({ className = "" }: { className?: string }) {
  return (
    <section data-testid="beautiful-beaches" className={`${className} rounded-3xl border border-[#34D399]/25 bg-[#070F18]/60 p-4 backdrop-blur-md`}>
      <h2 className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#6EE7B7]"><Sparkles size={12} /> most beautiful beaches in the world</h2>
      <p className="mt-1 text-xs text-[#8BA2B9]">beaches that top travellers' lists again and again</p>
      <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">{BEST.map(([slug, name, where], i) => <Pick key={slug} slug={slug} name={name} where={where} i={i} />)}</ul>
    </section>
  );
}
