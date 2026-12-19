import { Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef } from "react";
import { setSeaSounds, useSeaSounds, useSeaWave, useSeaWeather } from "../lib/seaAmbience";
import { makeSea } from "../lib/seaSounds";
import { track } from "../lib/track";

export function SeaSoundsPlayer() {
  const on = useSeaSounds(), wave = useSeaWave(), weather = useSeaWeather();
  const sea = useRef(makeSea());
  useEffect(() => {
    if (on) sea.current.update(Math.min(wave ?? 0.6, 1.5), 0.18);
    else sea.current.stop();
  }, [on, wave]);
  useEffect(() => { sea.current.setWeather(weather || { rain: 0, wind: 0, thunder: false }); }, [weather, on]);
  useEffect(() => () => sea.current.stop(), []);
  return null;
}

export function SeaSoundsToggle({ className = "", pill = false }: { className?: string; pill?: boolean }) {
  const on = useSeaSounds();
  const toggle = () => { if (!on) track("sea_sounds_play"); setSeaSounds(!on); };
  const label = on ? "Stop seaside sounds" : "Play seaside sounds gently in the background";
  const icon = on ? <Volume2 size={pill ? 15 : 10} className="animate-pulse text-[#7DD3FC]" /> : <VolumeX size={pill ? 15 : 10} className="text-[#7DD3FC]" />;
  if (pill) return (
    <button data-testid="sea-sounds-btn" aria-pressed={on} onClick={toggle} aria-label={label} title={label}
      className={`tide-btn flex h-12 items-center gap-2 rounded-full border px-4 text-xs font-semibold backdrop-blur-md transition-colors ${on ? "border-[#38BDF8] bg-[#38BDF8]/20 text-[#E0F2FE]" : "border-[#7DD3FC]/30 bg-[#070F18]/55 text-[#E0F2FE] hover:bg-[#070F18]/80"} ${className}`}>
      {icon} sea sounds
    </button>
  );
  return (
    <button data-testid="sea-sounds-link-btn" aria-pressed={on} aria-label={label} onClick={toggle} className={`inline-flex items-center gap-1 hover:text-[#F0F9FF] ${on ? "text-[#7DD3FC]" : ""} ${className}`}>
      {icon} sea sounds
    </button>
  );
}
