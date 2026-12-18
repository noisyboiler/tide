import { ArrowDown, ArrowUp, MapPin, Sunrise, Sunset } from "lucide-react";
import { TideCard } from "../lib/api";
import { setFocusPlace } from "../lib/focusPlace";
import { curve } from "./TideCurve";
import { SwimLine } from "./BestSwimTime";

const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

export function TideCardAttachment({ card }: { card: TideCard }) {
  const { d, area } = curve({ levels: card.levels, utc_offset_seconds: 0 });
  return (
    <figure data-testid="wave-tide-card" className="my-2.5 rounded-2xl border border-[#1E3A57]/70 bg-[#0B1A2A]/70 p-3 text-[#C9DCEC]">
      <button data-testid="wave-tide-card-place" onClick={(e) => { e.stopPropagation(); setFocusPlace({ name: card.name, area: card.area, lat: card.lat, lon: card.lon }); }}
        title="show this beach" className="flex max-w-full items-center gap-1.5 truncate text-sm font-semibold text-white hover:text-[#7DD3FC]">
        <MapPin size={13} className="shrink-0 text-[#FF6B6B]" />{card.name}
      </button>
      <p className="mt-0.5 truncate font-mono text-[10px] opacity-70">{[card.area, day(card.date), card.timezone].filter(Boolean).join(" · ")}</p>
      <svg viewBox="0 0 240 44" className="mt-2 h-14 w-full" preserveAspectRatio="none" aria-hidden>
        <path d={area} fill="#38BDF8" opacity="0.15" />
        <path d={d} fill="none" stroke="#38BDF8" strokeWidth="1.5" />
      </svg>
      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[10px]">
        {card.events.map((e) => (
          <span key={`${e.type}${e.time}`} className="flex items-center gap-0.5">{e.type === "high" ? <ArrowUp size={10} /> : <ArrowDown size={10} />}{e.type} {e.time}</span>
        ))}
        {card.sunrise && <span className="flex items-center gap-0.5 text-[#FCD34D]"><Sunrise size={10} />{card.sunrise}</span>}
        {card.sunset && <span className="flex items-center gap-0.5 text-[#FDBA74]"><Sunset size={10} />{card.sunset}</span>}
      </div>
      {card.best && <SwimLine best={card.best} testId="wave-tide-card-swim" className="mt-1.5 border-t border-[#1E3A57]/70 pt-1.5" />}
    </figure>
  );
}
