import { CloudLightning, Wind } from "lucide-react";
import { useWeather } from "../lib/weather";

export function WeatherWarning({ lat, lon, compact = false }: { lat: number; lon: number; compact?: boolean }) {
  const w = useWeather(lat, lon);
  if (!w?.warnings?.length) return null;
  return (
    <div data-testid="weather-warnings" className={compact ? "mt-2 space-y-1" : "mt-3 space-y-2"}>
      {w.warnings.map((x) => {
        const Icon = x.kind === "thunder" ? CloudLightning : Wind;
        const tone = x.level === "danger" ? "border-[#FF6B6B]/60 bg-[#FF6B6B]/15 text-[#FFB4B4]" : "border-[#FBBF24]/50 bg-[#FBBF24]/10 text-[#FCD34D]";
        return (
          <p key={x.kind} data-testid={`weather-warning-${x.kind}`} role="alert"
            className={`flex max-w-xl items-start gap-2 rounded-2xl border font-semibold ${tone} ${compact ? "px-3 py-1.5 text-xs" : "px-4 py-3 text-sm sm:text-base"}`}>
            <Icon size={compact ? 14 : 18} className="mt-0.5 shrink-0" /> {x.text}
          </p>
        );
      })}
    </div>
  );
}
