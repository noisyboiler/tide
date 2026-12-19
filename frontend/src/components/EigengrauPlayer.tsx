import { Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef } from "react";
import { setEigengrau, useEigengrau, useSeaWave } from "../lib/eigengrau";
import { makeSea } from "../lib/seaSounds";
import { track } from "../lib/track";

function SeaMix() {
  const on = useEigengrau(), wave = useSeaWave();
  const sea = useRef(makeSea());
  useEffect(() => {
    if (on && wave != null) sea.current.update(wave, 0.22);
    else sea.current.stop();
  }, [on, wave]);
  useEffect(() => () => sea.current.stop(), []);
  return null;
}

export function EigengrauPlayer() {
  const on = useEigengrau();
  return <><SeaMix />{on && <EigengrauFrame />}</>;
}

function EigengrauFrame() {
  return (
    <iframe src="https://eigengrau.life" title="eigengrau music" allow="autoplay" aria-hidden tabIndex={-1} data-testid="eigengrau-frame"
      className="pointer-events-none fixed bottom-0 left-0 h-px w-px border-0 opacity-0" />
  );
}

export function EigengrauToggle({ className = "", pill = false }: { className?: string; pill?: boolean }) {
  const on = useEigengrau();
  const toggle = () => { if (!on) track("eigengrau_play"); setEigengrau(!on); };
  if (pill) return (
    <button data-testid="eigengrau-btn" aria-pressed={on} onClick={toggle} aria-label={on ? "Stop eigengrau music" : "Play eigengrau music"} title={on ? "stop the music" : "play music from eigengrau"}
      className={`tide-btn group flex h-12 items-center rounded-full border px-4 text-xs font-semibold backdrop-blur-md transition-colors ${on ? "border-[#38BDF8] bg-[#38BDF8]/20 text-[#E0F2FE]" : "border-[#7DD3FC]/30 bg-[#070F18]/55 text-[#E0F2FE] hover:bg-[#070F18]/80"} ${className}`}>
      <span data-testid="eigengrau-icon" className={`flex overflow-hidden transition-[max-width,margin,opacity] duration-300 ${on ? "mr-1.5 max-w-[16px] opacity-100" : "max-w-0 opacity-0 group-hover:mr-1.5 group-hover:max-w-[16px] group-hover:opacity-100 group-focus-visible:mr-1.5 group-focus-visible:max-w-[16px] group-focus-visible:opacity-100"}`}>
        {on ? <Volume2 size={14} className="animate-pulse text-[#7DD3FC]" /> : <VolumeX size={14} className="text-[#7DD3FC]" />}
      </span>
      eigengrau
    </button>
  );
  return (
    <button data-testid="eigengrau-link-btn" aria-pressed={on} onClick={toggle} className={`group inline-flex items-center gap-1 hover:text-[#F0F9FF] ${on ? "text-[#7DD3FC]" : ""} ${className}`}>
      <span className={on ? "flex" : "hidden group-hover:flex"}>{on ? <Volume2 size={10} className="animate-pulse" /> : <VolumeX size={10} />}</span> eigengrau
    </button>
  );
}
