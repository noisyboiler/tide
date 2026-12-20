import { Biohazard } from "lucide-react";
import { spillsNear, useSewage } from "../lib/sewage";

export function SewageBadge({ lat, lon, testId, className = "" }: { lat: number; lon: number; testId?: string; className?: string }) {
  const n = spillsNear(useSewage(), lat, lon);
  if (!n) return null;
  return (
    <span data-testid={testId} title={`sewage spilling from ${n} storm overflow${n > 1 ? "s" : ""} within 3 km right now`}
      className={`inline-flex items-center gap-1 rounded-full bg-[#DC2626] px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-white shadow-[0_0_10px_rgba(220,38,38,0.6)] ${className}`}>
      <Biohazard size={10} strokeWidth={3} /> sewage
    </span>
  );
}
