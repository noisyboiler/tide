import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { api } from "../lib/api";
import type { Bg } from "./RotatingBackground";
import { tidyTitle } from "./PhotoInfoCard";

interface Tides { timezone: string; events: { type: "high" | "low"; time: string; height: number }[] }
const cache = new Map<string, Promise<Tides | null>>();
const tidesFor = (lat: number, lon: number) => {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  if (!cache.has(key)) cache.set(key, api<Tides>(`/tides?lat=${lat}&lon=${lon}`).catch(() => null));
  return cache.get(key) as Promise<Tides | null>;
};

export function CalmClock({ calm, scene }: { calm: boolean; scene: Bg }) {
  const [now, setNow] = useState(new Date());
  const [tides, setTides] = useState<Tides | null>(null);
  const has = typeof scene.lat === "number" && typeof scene.lon === "number";

  useEffect(() => {
    if (!calm) return;
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(t);
  }, [calm]);
  useEffect(() => {
    setTides(null);
    if (calm && has) tidesFor(scene.lat as number, scene.lon as number).then(setTides);
  }, [calm, has, scene.lat, scene.lon]);

  return (
    <div data-testid="calm-clock" aria-hidden={!calm}
      className={`pointer-events-none absolute bottom-10 left-10 z-10 text-white transition-opacity duration-1000 [text-shadow:0_2px_16px_rgba(0,0,0,0.6)] ${calm ? "opacity-90 delay-700" : "opacity-0"}`}>
      <p data-testid="calm-clock-time" className="font-display text-6xl font-light tracking-tight">{now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</p>
      <p className="mt-1 font-mono text-[11px] lowercase tracking-wider text-white/75">{now.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })}</p>
      {tides && tides.events.length > 0 && (
        <div data-testid="calm-tides" className="mt-4 font-mono text-[11px] text-white/95 [text-shadow:0_1px_6px_rgba(0,0,0,0.9)]">
          <p className="mb-1 text-white/80">tides at {tidyTitle(scene.title) || "this coast"} · {tides.timezone}</p>
          <p className="flex flex-wrap gap-x-4 gap-y-1">
            {tides.events.map((e) => (
              <span key={e.type + e.time} className="flex items-center gap-1">
                {e.type === "high" ? <ArrowUp size={11} className="text-[#7DD3FC]" /> : <ArrowDown size={11} className="text-[#7DD3FC]/70" />}
                {e.type} {e.time}
              </span>
            ))}
          </p>
        </div>
      )}
    </div>
  );
}
