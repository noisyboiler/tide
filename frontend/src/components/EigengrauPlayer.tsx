import { Music2 } from "lucide-react";
import { setEigengrau, useEigengrau } from "../lib/eigengrau";
import { track } from "../lib/track";

export function EigengrauPlayer() {
  const on = useEigengrau();
  if (!on) return null;
  return (
    <iframe src="https://eigengrau.life" title="eigengrau music" allow="autoplay" aria-hidden tabIndex={-1} data-testid="eigengrau-frame"
      className="pointer-events-none fixed bottom-0 left-0 h-px w-px border-0 opacity-0" />
  );
}

export function EigengrauToggle({ className = "" }: { className?: string }) {
  const on = useEigengrau();
  return (
    <button data-testid="eigengrau-btn" aria-pressed={on} onClick={() => { if (!on) track("eigengrau_play"); setEigengrau(!on); }}
      className={`inline-flex items-center gap-1.5 hover:text-[#F0F9FF] ${on ? "text-[#7DD3FC]" : ""} ${className}`}>
      <Music2 size={11} className={on ? "animate-pulse" : ""} /> {on ? "eigengrau playing · stop" : "play eigengrau"}
    </button>
  );
}
