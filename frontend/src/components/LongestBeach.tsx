import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Ruler } from "lucide-react";
import { api, mediaUrl } from "../lib/api";

const RUNNERS: [string, string, string][] = [
  ["ninety-mile-beach-victoria", "Ninety Mile Beach, Australia", "about 151 km"],
  ["cox-s-bazar-beach-coxs-bazar", "Cox's Bazar, Bangladesh", "about 120 km, the longest natural unbroken sea beach"],
];

export function LongestBeach({ className = "" }: { className?: string }) {
  const [photo, setPhoto] = useState<string | null>(null);
  useEffect(() => {
    api<{ photos: { url: string }[] }>("/beach-pages/praia-do-cassino-rio-grande").then((r) => setPhoto(r.photos?.[0]?.url || null)).catch(() => {});
  }, []);
  return (
    <section data-testid="longest-beach" className={`${className} overflow-hidden rounded-3xl border border-[#FCD34D]/25 bg-[#070F18]/60 backdrop-blur-md`}>
      <Link to="/beach/praia-do-cassino-rio-grande" data-testid="longest-beach-link" className="group relative block h-40 overflow-hidden bg-gradient-to-r from-[#C8B48A]/40 via-[#0E3A5C] to-[#155E75]">
        {photo && <img src={mediaUrl(photo)} alt="Praia do Cassino, Brazil" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />}
        <span className="absolute inset-0 bg-gradient-to-t from-[#070F18] via-[#070F18]/40 to-transparent" />
        <span className="absolute inset-x-0 bottom-0 p-4">
          <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#FCD34D]"><Ruler size={12} /> longest beach in the world</span>
          <span className="mt-1 block font-display text-2xl font-bold group-hover:text-[#FDE68A]">Praia do Cassino, Brazil</span>
          <span className="block font-mono text-[11px] text-[#E0F2FE]">about 212 km of unbroken sand, from Rio Grande south to the Uruguay border</span>
        </span>
      </Link>
      <div className="p-4 pt-3">
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#577390]">also very long</p>
        <ul className="mt-1 space-y-1">
          {RUNNERS.map(([slug, name, len]) => (
            <li key={slug}><Link to={`/beach/${slug}`} data-testid={`longest-beach-runner-${slug}`} className="text-sm hover:text-[#7DD3FC]">{name} <span className="font-mono text-[11px] text-[#8BA2B9]">· {len}</span></Link></li>
          ))}
        </ul>
        <p className="mt-2 text-[9px] text-[#577390]">lengths vary by how they are measured. Cassino is often listed as the longest by Guinness World Records</p>
      </div>
    </section>
  );
}
