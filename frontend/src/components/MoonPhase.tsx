import { moonPath, moonTonight } from "../lib/moon";

export function MoonPhase({ className = "", date }: { className?: string; date?: Date }) {
  const m = moonTonight(date);
  return (
    <span data-testid="moon-phase" title={`${date ? "that night" : "tonight"}: ${m.name}, ${Math.round(m.lit * 100)}% lit`} className={`inline-flex items-center gap-1 ${className}`}>
      <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden>
        <circle cx="6" cy="6" r="5" fill="#1E3A57" stroke="#C9DCEC" strokeOpacity="0.35" strokeWidth="0.6" />
        <path d={moonPath(m.phase)} fill="#F0F9FF" />
      </svg>
      <span data-testid="moon-phase-name">{m.name}</span>
    </span>
  );
}
