import { useEffect, useState } from "react";
import { Bus, Car, Footprints, Navigation } from "lucide-react";
import { api } from "../lib/api";
import { directionsUrl, duration } from "../lib/directions";
import { useMyLocation } from "../lib/location";
import { track } from "../lib/track";

interface Travel { straight_km: number; drive?: { min: number; km: number }; walk?: { min: number; km: number } }

export function BeachDirections({ name, lat, lon }: { name: string; lat: number; lon: number }) {
  const me = useMyLocation();
  const ready = me.status === "granted" && me.nameLat !== undefined && me.nameLon !== undefined;
  const [t, setT] = useState<Travel | null>(null);
  useEffect(() => {
    setT(null);
    if (!ready) return;
    api<Travel>(`/travel?from_lat=${me.nameLat}&from_lon=${me.nameLon}&to_lat=${lat}&to_lon=${lon}`).then(setT).catch(() => {});
  }, [ready, me.nameLat, me.nameLon, lat, lon]);
  const go = (mode: "drive" | "walk" | "transit") => track("beach_directions", { beach_name: name, mode });
  const here = t && t.straight_km < 0.3;
  return (
    <div className="flex flex-col items-start gap-1.5">
      <a data-testid="beach-directions-btn" href={directionsUrl(lat, lon, name)} target="_blank" rel="noreferrer" onClick={() => go("drive")} aria-label={`Directions to ${name}`}
        className="tide-btn flex h-12 items-center gap-2 rounded-full border border-[#38BDF8]/50 bg-[#38BDF8]/15 px-5 text-sm font-semibold text-[#E0F2FE] backdrop-blur-md transition-colors hover:bg-[#38BDF8]/25">
        <Navigation size={15} className="text-[#7DD3FC]" /> directions
      </a>
      {t && (
        <div data-testid="beach-travel-times" className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-[#BAE6FD]">
          {here ? <span>you're here</span> : (
            <>
              {t.drive && <a href={directionsUrl(lat, lon, name, "drive")} target="_blank" rel="noreferrer" onClick={() => go("drive")} data-testid="beach-travel-drive" className="flex items-center gap-1 hover:text-white"><Car size={11} /> {duration(t.drive.min)} · {Math.round(t.drive.km)} km</a>}
              {t.walk && <a href={directionsUrl(lat, lon, name, "walk")} target="_blank" rel="noreferrer" onClick={() => go("walk")} data-testid="beach-travel-walk" className="flex items-center gap-1 hover:text-white"><Footprints size={11} /> {duration(t.walk.min)}</a>}
              <a href={directionsUrl(lat, lon, name, "transit")} target="_blank" rel="noreferrer" onClick={() => go("transit")} data-testid="beach-travel-transit" className="flex items-center gap-1 hover:text-white"><Bus size={11} /> transit times</a>
              {!t.drive && <span>{Math.round(t.straight_km)} km away</span>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
