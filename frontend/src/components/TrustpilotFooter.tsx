import { useLocation } from "react-router-dom";
import { Star } from "lucide-react";

const DOMAIN = "tide.cool";

export function TrustpilotFooter() {
  const { pathname } = useLocation();
  if (pathname === "/map") return null;
  return (
    <div data-testid="trustpilot-footer" className="bg-[#070F18] px-4 pb-28 pt-2 sm:px-10 md:pb-12">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-[#1E3A57] bg-[#0B1724]/70 px-4 py-3">
        <span className="flex gap-0.5" aria-hidden>{[0, 1, 2, 3, 4].map((i) => <span key={i} className="flex h-5 w-5 items-center justify-center bg-[#00B67A]"><Star size={13} fill="#fff" stroke="#fff" /></span>)}</span>
        <span className="text-sm text-[#C9DCEC]">enjoying Tide? tell others on <b className="text-white">Trustpilot</b></span>
        <span className="ml-auto flex gap-2">
          <a data-testid="trustpilot-read-reviews" href={`https://www.trustpilot.com/review/${DOMAIN}`} target="_blank" rel="noopener noreferrer"
            className="rounded-full border border-[#1E3A57] px-3 py-1.5 font-mono text-[11px] text-[#C9DCEC] transition-colors hover:border-[#00B67A] hover:text-white">read reviews</a>
          <a data-testid="trustpilot-write-review" href={`https://www.trustpilot.com/evaluate/${DOMAIN}`} target="_blank" rel="noopener noreferrer"
            className="rounded-full bg-[#00B67A] px-3 py-1.5 font-mono text-[11px] font-semibold text-white transition-colors hover:bg-[#00A06B]">write a review</a>
        </span>
      </div>
    </div>
  );
}
