import { AlertTriangle, Waves } from "lucide-react";

type Safety = { level: "danger" | "warn" | "ok" | "unknown"; text: string };

const STYLE = { danger: "bg-[#FF6B6B]/20 text-[#FFB4B4] border-[#FF6B6B]/70 font-semibold shadow-[0_0_18px_rgba(255,107,107,0.35)]", warn: "bg-[#FBBF24]/10 text-[#FCD34D] border-[#FBBF24]/30", ok: "bg-[#34D399]/10 text-[#6EE7B7] border-[#34D399]/30", unknown: "bg-[#102235] text-[#8BA2B9] border-[#1E3A57]" };

const SIZE = (danger: boolean, big?: boolean) =>
  danger ? (big ? "gap-2 px-5 py-2.5 text-base" : "gap-1.5 px-3 py-1 text-xs") : big ? "gap-1 px-3 py-1.5 text-xs" : "gap-1 px-2 py-0.5 text-[10px]";

export const SafetyBadge = ({ s, testId, big }: { s: Safety; testId: string; big?: boolean }) => {
  const danger = s.level === "danger";
  const icon = danger ? (big ? 20 : 14) : big ? 13 : 10;
  return (
    <span data-testid={testId} data-level={s.level}
      className={`mt-1 inline-flex max-w-full flex-wrap items-center rounded-full border font-mono ${SIZE(danger, big)} ${STYLE[s.level]}`}>
      {s.level === "ok" ? <Waves size={icon} /> : <AlertTriangle size={icon} className={danger ? "animate-pulse" : ""} />}
      {s.text}
    </span>
  );
};
