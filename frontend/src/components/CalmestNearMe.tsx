import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import * as Popover from "@radix-ui/react-popover";
import { AlertTriangle, Navigation, Waves } from "lucide-react";
import { api } from "../lib/api";
import { requestLocation, useMyLocation } from "../lib/location";
import { track } from "../lib/track";

interface Calm { slug: string; name: string; area: string; km: number; lat: number; lon: number; wave_height: number; water_temp?: number | null; rating: string; safety?: { level: string; text: string } }

export function CalmestNearMe() {
  const me = useMyLocation();
  const [open, setOpen] = useState(false);
  const [beach, setBeach] = useState<Calm | null | undefined>(undefined);
  const [error, setError] = useState("");
  const ready = me.status === "granted" && me.lat !== undefined && me.lon !== undefined;

  useEffect(() => {
    if (!open || !ready || beach !== undefined) return;
    api<{ beach: Calm | null }>(`/calmest-near?lat=${me.lat}&lon=${me.lon}`)
      .then((r) => { setBeach(r.beach); if (r.beach) track("calmest_near_me", { beach_name: r.beach.name }); })
      .catch(() => setError("The swim finder is out of reach, try again soon"));
  }, [open, ready, beach, me.lat, me.lon]);

  const onOpen = (o: boolean) => {
    setOpen(o);
    if (o && !ready && me.status !== "denied" && me.status !== "unsupported") requestLocation();
  };
  return (
    <Popover.Root open={open} onOpenChange={onOpen}>
      <Popover.Trigger asChild>
        <button data-testid="calmest-near-me-btn" className="tide-btn flex items-center gap-2.5 rounded-full border border-[#34D399]/40 bg-[#070F18]/50 px-7 py-3.5 text-base font-semibold text-[#E0F2FE] backdrop-blur-md hover:bg-[#070F18]/80">
          <Waves size={18} className="text-[#6EE7B7]" /> explore your nearest safe swims
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content side="bottom" align="start" sideOffset={10} data-testid="calmest-near-me-card"
          className="tide-pop z-50 w-72 rounded-2xl border border-[#1E3A57] bg-[#0B1724]/95 p-4 text-[#F0F9FF] shadow-2xl backdrop-blur-xl">
          {me.status === "denied" || me.status === "unsupported" ? <p data-testid="calmest-near-me-blocked" className="text-xs text-[#C9DCEC]">location is blocked in your browser. allow it to find calm water nearby, or <Link to="/beaches" className="text-[#7DD3FC] hover:underline">explore beaches</Link></p>
            : !ready ? <p className="text-xs text-[#8BA2B9]">allow your location so tide can look along your coast…</p>
            : error ? <p className="text-xs text-[#FF6B6B]">{error}</p>
            : beach === undefined ? <p className="text-xs text-[#8BA2B9]">checking the waves within an hour or so…</p>
            : beach === null ? <p data-testid="calmest-near-me-none" className="text-xs text-[#8BA2B9]">no beaches with a wave forecast within about 60 km</p>
            : (
              <>
              {beach.safety?.level === "warn" && (
                <p data-testid="calmest-near-me-caution" className="mb-3 flex items-start gap-2 rounded-xl border border-[#FBBF24]/50 bg-[#FBBF24]/10 px-3 py-2 text-xs font-semibold text-[#FCD34D]">
                  <AlertTriangle size={15} className="mt-px shrink-0" /> {beach.safety.text}
                </p>
              )}
              {beach.safety?.level === "danger" && (
                <p data-testid="calmest-near-me-unsafe" className="mb-3 flex items-start gap-2 rounded-xl border border-[#FF6B6B]/60 bg-[#FF6B6B]/15 px-3 py-2 text-xs font-semibold text-[#FFB4B4]">
                  <AlertTriangle size={15} className="mt-px shrink-0" /> nowhere is safe to swim within ~60 km right now. this is just the calmest
                </p>
              )}
              <Link to={`/beach/${beach.slug}`} data-testid="calmest-near-me-link" className="group block">
                <span className="block font-mono text-[10px] uppercase tracking-[0.25em] text-[#6EE7B7]">calmest within ~60 km</span>
                <span data-testid="calmest-near-me-name" className="mt-1 block font-display text-base font-bold leading-snug group-hover:text-[#7DD3FC]">{beach.name}</span>
                <span className="block truncate text-[11px] text-[#8BA2B9]">{beach.area}</span>
                <span className="mt-2 block font-mono text-[11px] text-[#C9DCEC]">{beach.rating} · waves {beach.wave_height.toFixed(1)} m · {beach.km} km away{beach.water_temp != null ? ` · sea ${Math.round(beach.water_temp)}°C` : ""}</span>
                <span className="mt-2 block text-[10px] text-[#577390]">straight-line distance, roughly an hour's drive. a forecast, not a safety check</span>
              </Link>
              <a data-testid="calmest-near-me-directions" target="_blank" rel="noreferrer" onClick={() => track("safe_swim_directions", { beach_name: beach.name })}
                href={`https://www.google.com/maps/dir/?api=1&destination=${beach.lat},${beach.lon}${ready ? `&origin=${me.lat},${me.lon}` : ""}`}
                className="mt-3 flex items-center justify-center gap-2 rounded-full bg-[#34D399] px-4 py-2 text-sm font-semibold text-[#052E1F] transition-colors hover:bg-[#6EE7B7]">
                <Navigation size={15} /> directions
              </a>
              </>
            )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
