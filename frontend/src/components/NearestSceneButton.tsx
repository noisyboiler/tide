import { useEffect, useState } from "react";
import { LocateFixed } from "lucide-react";
import { useMyLocation } from "../lib/location";
import { Bg, loadBackgrounds } from "./RotatingBackground";
import { tidyTitle } from "./PhotoInfoCard";

const km = (a: [number, number], b: [number, number]) => {
  const rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad;
  const dLon = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};

export function NearestSceneButton({ onPick, className = "" }: { onPick: (url: string) => void; className?: string }) {
  const me = useMyLocation();
  const [nearest, setNearest] = useState<{ bg: Bg; dist: number } | null>(null);

  useEffect(() => {
    if (me.status !== "granted" || me.lat === undefined || me.lon === undefined) return;
    const here: [number, number] = [me.lat, me.lon];
    loadBackgrounds().then((list) => {
      let best: { bg: Bg; dist: number } | null = null;
      for (const b of list) {
        if (typeof b.lat !== "number" || typeof b.lon !== "number") continue;
        const dist = km(here, [b.lat, b.lon]);
        if (!best || dist < best.dist) best = { bg: b, dist };
      }
      setNearest(best);
    });
  }, [me.status, me.lat, me.lon]);

  if (!nearest) return null;
  const label = `nearest view: ${tidyTitle(nearest.bg.title)} · ${nearest.dist < 10 ? nearest.dist.toFixed(1) : Math.round(nearest.dist)} km away`;
  return (
    <button data-testid="nearest-scene-btn" onClick={() => onPick(nearest.bg.url)} aria-label={label} title={label}
      className={`tide-btn flex items-center justify-center rounded-full border border-[#7DD3FC]/30 bg-[#070F18]/55 text-[#7DD3FC] backdrop-blur-md transition-colors hover:bg-[#070F18]/80 ${className}`}>
      <LocateFixed size={15} />
    </button>
  );
}
