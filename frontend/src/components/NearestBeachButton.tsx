import { Link } from "react-router-dom";
import { useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { ExternalLink, MapPin, Thermometer, TreePalm, Waves } from "lucide-react";
import { api } from "../lib/api";
import { useMyLocation } from "../lib/location";
import { BestSwimTime } from "./BestSwimTime";

interface Conditions { water_temp: number | null; wave_height: number | null; wave_period: number | null }
const swimRating = (h: number) => (h < 0.5 ? { label: "calm", tone: "bg-[#14B8A6]/20 text-[#5EEAD4]", note: "gentle water, good for a swim" }
  : h < 1.25 ? { label: "choppy", tone: "bg-[#FBBF24]/20 text-[#FCD34D]", note: "some swell, take care" }
  : { label: "rough", tone: "bg-[#FF6B6B]/20 text-[#FCA5A5]", note: "big waves, best enjoyed from the shore" });

interface Beach { name: string; area: string; lat: number; lon: number; km: number; slug?: string; conditions?: Conditions | null }

export function NearestBeachButton({ align = "end" }: { align?: "start" | "end" }) {
  const me = useMyLocation();
  const [beach, setBeach] = useState<Beach | null | undefined>(undefined);
  const [error, setError] = useState("");
  if (me.status !== "granted" || me.nameLat === undefined || me.nameLon === undefined) return null;

  const find = () => {
    if (beach !== undefined) return;
    setError("");
    api<{ beach: Beach | null }>(`/nearest-beach?lat=${me.nameLat}&lon=${me.nameLon}`)
      .then((r) => setBeach(r.beach))
      .catch(() => setError("The beach finder is out of reach, try again soon"));
  };
  const dist = beach ? (beach.km < 10 ? beach.km.toFixed(1) : Math.round(beach.km)) : "";

  return (
    <Popover.Root onOpenChange={(o) => o && find()}>
      <Popover.Trigger asChild>
        <button data-testid="nearest-beach-btn" aria-label="Find your nearest beach"
          className="tide-btn flex h-12 items-center gap-1.5 rounded-full border border-[#7DD3FC]/30 bg-[#070F18]/55 px-4 text-xs font-semibold text-[#E0F2FE] backdrop-blur-md transition-colors hover:bg-[#070F18]/80">
          <TreePalm size={15} className="text-[#7DD3FC]" /> your nearest beach
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content side="top" align={align} sideOffset={10} data-testid="nearest-beach-card"
          className="tide-pop z-50 w-64 rounded-2xl border border-[#1E3A57] bg-[#0B1724]/95 p-4 text-[#F0F9FF] shadow-2xl backdrop-blur-xl">
          {error ? <p className="text-xs text-[#FF6B6B]">{error}</p>
            : beach === undefined ? <p className="text-xs text-[#8BA2B9]">looking along the coast…</p>
            : beach === null ? <p data-testid="nearest-beach-none" className="text-xs text-[#8BA2B9]">no named beach close by, the sea is a little further away</p>
            : (
              <>
                <p data-testid="nearest-beach-name" className="font-display text-base font-bold leading-snug">
                  {beach.slug ? <Link to={`/beach/${beach.slug}`} data-testid="nearest-beach-page-link" className="hover:text-[#7DD3FC]">{beach.name}</Link> : beach.name}
                </p>
                <p className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-[#38BDF8]"><MapPin size={12} /> {dist} km away</p>
                {beach.area && <p className="mt-0.5 pl-[18px] text-xs text-[#C9DCEC]">{beach.area}</p>}
                {beach.conditions?.wave_height != null && (() => {
                  const r = swimRating(beach.conditions.wave_height);
                  return (
                    <p data-testid="swim-rating" className="mt-3 flex items-center gap-2 text-xs">
                      <span className={`rounded-full px-2.5 py-0.5 font-semibold ${r.tone}`}>{r.label}</span>
                      <span className="text-[#8BA2B9]">{r.note}</span>
                    </p>
                  );
                })()}
                <BestSwimTime lat={beach.lat} lon={beach.lon} testId="nearest-beach-best-swim" className="mt-2 text-[#C9DCEC]" />
                {beach.conditions && (
                  <div data-testid="nearest-beach-conditions" className="mt-3 grid grid-cols-2 gap-2">
                    {beach.conditions.water_temp !== null && (
                      <div className="rounded-xl bg-[#102235] px-3 py-2">
                        <p className="flex items-center gap-1 font-mono text-[9px] uppercase tracking-wider text-[#8BA2B9]"><Thermometer size={10} /> water</p>
                        <p data-testid="nearest-beach-water-temp" className="mt-0.5 font-display text-lg font-semibold">{beach.conditions.water_temp.toFixed(1)}°C</p>
                      </div>
                    )}
                    {beach.conditions.wave_height !== null && (
                      <div className="rounded-xl bg-[#102235] px-3 py-2">
                        <p className="flex items-center gap-1 font-mono text-[9px] uppercase tracking-wider text-[#8BA2B9]"><Waves size={10} /> waves</p>
                        <p data-testid="nearest-beach-wave-height" className="mt-0.5 font-display text-lg font-semibold">{beach.conditions.wave_height.toFixed(1)} m</p>
                        {beach.conditions.wave_period !== null && <p className="font-mono text-[9px] text-[#8BA2B9]">every {Math.round(beach.conditions.wave_period)} s</p>}
                      </div>
                    )}
                  </div>
                )}
                <a data-testid="nearest-beach-directions" href={`https://www.google.com/maps/dir/?api=1&destination=${beach.lat},${beach.lon}`} target="_blank" rel="noopener noreferrer"
                  className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#7DD3FC] hover:underline">directions <ExternalLink size={11} /></a>
              </>
            )}
          <p className="mt-3 border-t border-[#1E3A57] pt-2 font-mono text-[9px] text-[#577390]">beach data © OpenStreetMap contributors · sea data Open-Meteo</p>
          <Popover.Arrow className="fill-[#1E3A57]" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
