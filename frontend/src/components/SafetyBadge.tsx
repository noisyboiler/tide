import { AlertTriangle, Waves } from "lucide-react";

type Safety = { level: "danger" | "warn" | "ok"; text: string };

const STYLE = { danger: "bg-[#FF6B6B]/15 text-[#FF8A8A] border-[#FF6B6B]/40", warn: "bg-[#FBBF24]/10 text-[#FCD34D] border-[#FBBF24]/30", ok: "bg-[#34D399]/10 text-[#6EE7B7] border-[#34D399]/30" };

export const SafetyBadge = ({ s, testId, big }: { s: Safety; testId: string; big?: boolean }) => (
  <span data-testid={testId} data-level={s.level}
    className={`mt-1 inline-flex items-center whitespace-nowrap gap-1 rounded-full border font-mono ${big ? "px-3 py-1.5 text-xs" : "px-2 py-0.5 text-[10px]"} ${STYLE[s.level]}`}>
    {s.level === "ok" ? <Waves size={big ? 13 : 10} /> : <AlertTriangle size={big ? 13 : 10} />}
    {s.text}
  </span>
);
