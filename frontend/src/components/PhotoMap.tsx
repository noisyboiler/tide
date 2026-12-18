export const formatCoords = (lat: number, lon: number) =>
  `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? "N" : "S"}, ${Math.abs(lon).toFixed(2)}°${lon >= 0 ? "E" : "W"}`;

import { useMyLocation } from "../lib/location";

export function PhotoMap({ lat, lon, className = "", testId = "photo-map" }: { lat?: number; lon?: number; className?: string; testId?: string }) {
  const has = typeof lat === "number" && typeof lon === "number";
  const me = useMyLocation();
  return (
    <div data-testid={testId} className={`relative aspect-[2/1] overflow-hidden rounded-lg border border-[#1E3A57]/70 bg-[#070F18]/70 ${className}`}
      aria-label={has ? `Photo taken at ${formatCoords(lat, lon)}` : "Photo location unknown"} role="img">
      <img src="/world-map.png" alt="" className="h-full w-full opacity-90" />
      {me.status === "granted" && me.lat !== undefined && me.lon !== undefined && (
        <span data-testid={`${testId}-you`} title="you" className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white bg-[#38BDF8] shadow-[0_0_8px_#38BDF8]"
          style={{ left: `${((me.lon + 180) / 360) * 100}%`, top: `${((90 - me.lat) / 180) * 100}%` }} />
      )}
      {has ? (
        <span className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 transition-[left,top] duration-700"
          style={{ left: `${((lon + 180) / 360) * 100}%`, top: `${((90 - lat) / 180) * 100}%` }} data-testid={`${testId}-dot`}>
          <span className="absolute inset-0 animate-ping rounded-full bg-[#FF6B6B]/70" />
          <span className="absolute inset-0 rounded-full border border-white bg-[#FF6B6B]" />
        </span>
      ) : (
        <span className="absolute inset-0 flex items-center justify-center font-mono text-[10px] text-[#8BA2B9]">location unknown</span>
      )}
    </div>
  );
}
