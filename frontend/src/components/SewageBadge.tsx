import { Biohazard } from "lucide-react";
import { useSewage } from "../lib/sewage";

export function SewageBadge({ slug, testId, className = "" }: { slug: string; testId?: string; className?: string }) {
  const set = useSewage();
  if (!set?.has(slug)) return null;
  return (
    <span data-testid={testId} title="sewage is spilling from a storm overflow within 3 km right now"
      className={`inline-flex items-center gap-1 rounded-full bg-[#DC2626] px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-white shadow-[0_0_10px_rgba(220,38,38,0.6)] ${className}`}>
      <Biohazard size={10} strokeWidth={3} /> sewage
    </span>
  );
}
