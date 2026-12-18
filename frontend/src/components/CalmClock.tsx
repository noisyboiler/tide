import { useEffect, useState } from "react";
import type { Bg } from "./RotatingBackground";
import { tidyTitle } from "./PhotoInfoCard";
import { TideCurve } from "./TideCurve";
import { NearYouTides } from "./NearYouTides";

export function CalmClock({ calm, scene }: { calm: boolean; scene: Bg }) {
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    if (!calm) return;
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(t);
  }, [calm]);

  return (
    <div data-testid="calm-clock" aria-hidden={!calm}
      className={`pointer-events-none absolute bottom-10 left-10 z-10 text-white transition-opacity duration-1000 [text-shadow:0_2px_16px_rgba(0,0,0,0.6)] ${calm ? "opacity-90 delay-700" : "opacity-0"}`}>
      <p data-testid="calm-clock-date" className="font-mono text-[11px] lowercase tracking-wider text-white/75">{now.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })}</p>
      {calm && (
        <TideCurve lat={scene.lat} lon={scene.lon} label={`tides at ${tidyTitle(scene.title) || "this coast"}`} testId="calm-tides" moon
          className="mt-4 w-72 text-white/95 [text-shadow:0_1px_6px_rgba(0,0,0,0.9)]" />
      )}
      {calm && <NearYouTides testId="calm-you-tides" className="mt-4 w-72 text-white/95 [text-shadow:0_1px_6px_rgba(0,0,0,0.9)]" />}
    </div>
  );
}
