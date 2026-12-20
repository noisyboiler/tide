import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle } from "lucide-react";
import { api, mediaUrl } from "../lib/api";

const ALSO: [string, string, string][] = [
  ["playa-zicatela-san-pedro-mixtepec-distrito-22-municipality", "Playa Zicatela, Mexico", "the 'Mexican Pipeline': heavy shore break and strong rips"],
  ["boucan-canot-beach-saint-paul", "Boucan Canot, Réunion", "a run of fatal shark attacks. swimming only inside the nets"],
  ["praia-de-boa-viagem-recife", "Boa Viagem, Recife, Brazil", "shark attacks beyond the reef. signs warn swimmers to stay close in"],
  ["new-smyrna-beach-condado-de-volusia", "New Smyrna Beach, Florida", "more shark bites than almost anywhere, mostly minor ones on surfers"],
  ["seventy-five-mile-beach-queensland", "75 Mile Beach, K'gari, Australia", "strong rips and sharks. swimming in the sea is not advised"],
];

export function DangerousBeach({ className = "" }: { className?: string }) {
  const [photo, setPhoto] = useState<string | null>(null);
  useEffect(() => { api<{ photos: { url: string }[] }>("/beach-pages/hanakapiai-beach-kauai-county").then((r) => setPhoto(r.photos?.[0]?.url || null)).catch(() => {}); }, []);
  return (
    <section data-testid="dangerous-beach" className={`${className} overflow-hidden rounded-3xl border border-[#FF6B6B]/30 bg-[#070F18]/60 backdrop-blur-md`}>
      <Link to="/beach/hanakapiai-beach-kauai-county" data-testid="dangerous-beach-link" className="group relative flex min-h-60 items-end overflow-hidden bg-gradient-to-r from-[#7F1D1D]/50 via-[#0E3A5C] to-[#155E75]">
        {photo && <img src={mediaUrl(photo)} alt="Hanakāpīʻai Beach, Kauai" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />}
        <span className="absolute inset-0 bg-gradient-to-t from-[#070F18] via-[#070F18]/40 to-transparent" />
        <span className="relative block w-full p-4 pt-16">
          <span className="flex items-center gap-1.5 font-mono text-xl font-black uppercase tracking-[0.12em] [text-shadow:0_2px_10px_rgba(0,0,0,0.95)] sm:text-2xl text-[#FF6B6B]"><AlertTriangle size={24} strokeWidth={3} className="shrink-0" /> the most dangerous beaches</span>
          <span className="mt-1 block font-display text-3xl font-extrabold group-hover:text-[#FCA5A5]">Hanakāpīʻai Beach, Kauai</span>
          <span className="mt-1 block text-sm font-bold leading-snug text-[#F0F9FF] sm:text-base">a hand-made sign on the trail counts more than 80 drownings. powerful rips, no lifeguards, no reef</span>
        </span>
      </Link>
      <div className="px-4 pt-3">
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#577390]">also famously dangerous</p>
        <ul className="mt-1 space-y-1.5">
          {ALSO.map(([slug, name, why], i) => (
            <li key={slug}>
              <Link to={`/beach/${slug}`} data-testid={`dangerous-also-${i}`} className="group block text-sm">
                <span className="font-bold text-[#F0F9FF] group-hover:text-[#FCA5A5]">{name}</span>
                <span className="text-xs font-semibold text-[#C9DCEC]"> · {why}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <p className="px-4 py-3 text-xs font-semibold text-[#FCA5A5]">admire it from the sand. if you're caught in a rip, swim parallel to the shore and signal for help</p>
    </section>
  );
}
