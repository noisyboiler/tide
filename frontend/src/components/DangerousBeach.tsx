import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle } from "lucide-react";
import { api, mediaUrl } from "../lib/api";

export function DangerousBeach({ className = "" }: { className?: string }) {
  const [photo, setPhoto] = useState<string | null>(null);
  useEffect(() => { api<{ photos: { url: string }[] }>("/beach-pages/hanakapiai-beach-kauai-county").then((r) => setPhoto(r.photos?.[0]?.url || null)).catch(() => {}); }, []);
  return (
    <section data-testid="dangerous-beach" className={`${className} overflow-hidden rounded-3xl border border-[#FF6B6B]/30 bg-[#070F18]/60 backdrop-blur-md`}>
      <Link to="/beach/hanakapiai-beach-kauai-county" data-testid="dangerous-beach-link" className="group relative block h-40 overflow-hidden bg-gradient-to-r from-[#7F1D1D]/50 via-[#0E3A5C] to-[#155E75]">
        {photo && <img src={mediaUrl(photo)} alt="Hanakāpīʻai Beach, Kauai" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />}
        <span className="absolute inset-0 bg-gradient-to-t from-[#070F18] via-[#070F18]/40 to-transparent" />
        <span className="absolute inset-x-0 bottom-0 p-4">
          <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#FF6B6B]"><AlertTriangle size={12} /> often called the most dangerous beach</span>
          <span className="mt-1 block font-display text-2xl font-bold group-hover:text-[#FCA5A5]">Hanakāpīʻai Beach, Kauai</span>
          <span className="block font-mono text-[11px] text-[#E0F2FE]">a hand-made sign on the trail counts more than 80 drownings. powerful rips, no lifeguards, no reef</span>
        </span>
      </Link>
      <p className="px-4 py-3 text-[11px] text-[#8BA2B9]">admire it from the sand. if you're caught in a rip, swim parallel to the shore and signal for help</p>
    </section>
  );
}
