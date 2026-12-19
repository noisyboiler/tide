import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Trophy } from "lucide-react";
import { api } from "../lib/api";
import { countryOf, countrySlug, regionOf } from "../pages/CountryBeaches";

export function SwimRankBadge({ area }: { area: string }) {
  const [r, setR] = useState<{ rank: number | null; score?: number; of?: number } | null>(null);
  const country = countrySlug(countryOf(area)), region = countrySlug(regionOf(area));
  useEffect(() => {
    setR(null);
    if (region) api<{ rank: number | null; score?: number; of?: number }>(`/swim-league/rank?country=${country}&region=${region}`).then(setR).catch(() => {});
  }, [country, region]);
  if (!r?.rank) return null;
  const top = r.rank <= 3;
  return (
    <Link to={`/beaches/${country}/${region}`} data-testid="swim-rank-badge" title={`${regionOf(area)} ranks #${r.rank} of ${r.of} regions in today's best swimming league (average swim score ${r.score}/100)`}
      className={`mt-2 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] backdrop-blur-md transition-colors hover:border-[#FCD34D] ${top ? "border-[#FCD34D]/60 bg-[#FCD34D]/15 text-[#FDE68A]" : "border-[#1E3A57] bg-[#070F18]/60 text-[#C9DCEC]"}`}>
      <Trophy size={12} className="text-[#FCD34D]" /> {regionOf(area)} #{r.rank} for swimming today <span className="text-[#8BA2B9]">of {r.of} · {r.score}/100</span>
    </Link>
  );
}
