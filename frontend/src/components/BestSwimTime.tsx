import { useEffect, useState } from "react";
import { api, TideCard } from "../lib/api";

type Best = NonNullable<TideCard["best"]>;
const cache = new Map<string, Promise<Best | null>>();
const TONE = { calm: "text-[#5EEAD4]", choppy: "text-[#FCD34D]", rough: "text-[#FCA5A5]" };

export function BestSwimTime({ lat, lon, className = "", testId = "best-swim" }: { lat: number; lon: number; className?: string; testId?: string }) {
  const [best, setBest] = useState<Best | null | undefined>(undefined);
  useEffect(() => {
    const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
    if (!cache.has(key)) cache.set(key, api<{ best: Best | null }>(`/swim-time?lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}`).then((r) => r.best).catch(() => null));
    setBest(undefined);
    (cache.get(key) as Promise<Best | null>).then(setBest);
  }, [lat, lon]);
  return best ? <SwimLine best={best} className={className} testId={testId} /> : null;
}

export function SwimLine({ best, className = "", testId }: { best: Best; className?: string; testId?: string }) {
  const when = `${best.time}${best.day === "tomorrow" ? " tomorrow" : ""}`;
  return (
    <p data-testid={testId} className={`font-mono text-[10px] leading-snug ${className}`}>
      {best.rating === "rough"
        ? <>too rough for a swim, calmest around <span className={TONE.rough}>{when}</span> ({best.wave_height.toFixed(1)} m)</>
        : <>best swim <span className={`font-semibold ${TONE[best.rating]}`}>{when}</span> · {best.rating} · {best.wave_height.toFixed(1)} m · {best.tide} tide</>}
    </p>
  );
}
