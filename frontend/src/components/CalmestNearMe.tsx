import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import * as Popover from "@radix-ui/react-popover";
import { AlertTriangle, Navigation, Waves } from "lucide-react";
import { api } from "../lib/api";
import { requestLocation, useMyLocation } from "../lib/location";
import { track } from "../lib/track";

interface Calm { slug: string; name: string; area: string; km: number; lat: number; lon: number; wave_height: number; water_temp?: number | null; rating: string; safety?: { level: string; text: string }; calm?: boolean }

const trip = (km: number) => (km <= 5 ? `${Math.max(1, Math.round((km * 1.3) / 4.8 * 60))} min walk` : `~${Math.max(5, Math.round((km * 1.3) / 50 * 60))} min drive · ${Math.round((km * 1.3) / 4.8)} h walk`);
const tone = (lvl?: string) => (lvl === "ok" ? "text-[#6EE7B7]" : lvl === "warn" ? "text-[#FCD34D]" : "text-[#FCA5A5]");

function SwimRow({ b, i, from }: { b: Calm; i: number; from: [number, number] | null }) {
  return (
    <li className="flex items-start gap-2 rounded-xl border border-[#1E3A57] bg-[#070F18]/60 p-2.5">
      <Link to={`/beach/${b.slug}`} data-testid={`calmest-near-me-link-${i}`} className="group min-w-0 flex-1">
        <span data-testid={`calmest-near-me-name-${i}`} className="block truncate font-display text-sm font-bold group-hover:text-[#7DD3FC]">{b.name}</span>
        <span className={`block font-mono text-[10px] ${tone(b.safety?.level)}`}>waves {b.wave_height.toFixed(1)} m{b.water_temp != null ? ` · sea ${Math.round(b.water_temp)}°C` : ""}{b.safety && b.safety.level !== "ok" ? ` · ${b.safety.level === "warn" ? "take care" : "not safe"}` : ""}</span>
        <span className="block font-mono text-[10px] text-[#8BA2B9]">{b.km} km · {trip(b.km)}</span>
      </Link>
      <a data-testid={`calmest-near-me-directions-${i}`} target="_blank" rel="noreferrer" aria-label={`Directions to ${b.name}`} onClick={() => track("safe_swim_directions", { beach_name: b.name })}
        href={`https://www.google.com/maps/dir/?api=1&destination=${b.lat},${b.lon}${from ? `&origin=${from[0]},${from[1]}` : ""}`}
        className="shrink-0 rounded-full bg-[#34D399] p-2 text-[#052E1F] transition-colors hover:bg-[#6EE7B7]"><Navigation size={13} /></a>
    </li>
  );
}

export function CalmestNearMe() {
  const me = useMyLocation();
  const [open, setOpen] = useState(false);
  const [beach, setBeach] = useState<Calm | null | undefined>(undefined);
  const [beaches, setBeaches] = useState<Calm[]>([]);
  const [error, setError] = useState("");
  const ready = me.status === "granted" && me.lat !== undefined && me.lon !== undefined;

  useEffect(() => {
    if (!open || !ready || beach !== undefined) return;
    api<{ beach: Calm | null; beaches?: Calm[] }>(`/calmest-near?lat=${me.lat}&lon=${me.lon}`)
      .then((r) => { setBeaches(r.beaches || (r.beach ? [r.beach] : [])); setBeach(r.beach); if (r.beach) track("calmest_near_me", { beach_name: r.beach.name }); })
      .catch(() => setError("The swim finder is out of reach, try again soon"));
  }, [open, ready, beach, me.lat, me.lon]);

  const onOpen = (o: boolean) => {
    setOpen(o);
    if (o && !ready && me.status !== "denied" && me.status !== "unsupported") requestLocation();
  };
  return (
    <Popover.Root open={open} onOpenChange={onOpen}>
      <Popover.Trigger asChild>
        <button data-testid="calmest-near-me-btn" className="tide-btn flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-[#34D399]/40 bg-[#070F18]/50 px-2 py-2 text-[11px] font-semibold text-[#E0F2FE] backdrop-blur-md hover:bg-[#070F18]/80">
          <Waves size={13} className="text-[#6EE7B7]" /> nearby safe swims
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content side="bottom" align="start" sideOffset={10} data-testid="calmest-near-me-card"
          className="tide-pop z-50 w-80 rounded-2xl border border-[#1E3A57] bg-[#0B1724]/95 p-4 text-[#F0F9FF] shadow-2xl backdrop-blur-xl">
          {me.status === "denied" || me.status === "unsupported" ? <p data-testid="calmest-near-me-blocked" className="text-xs text-[#C9DCEC]">location is blocked in your browser. allow it to find calm water nearby, or <Link to="/beaches" className="text-[#7DD3FC] hover:underline">explore beaches</Link></p>
            : !ready ? <p className="text-xs text-[#8BA2B9]">allow your location so tide can look along your coast…</p>
            : error ? <p className="text-xs text-[#FF6B6B]">{error}</p>
            : beach === undefined ? <p className="text-xs text-[#8BA2B9]">checking the waves within an hour or so…</p>
            : beach === null || !beaches.length ? <p data-testid="calmest-near-me-none" className="text-xs text-[#8BA2B9]">no beaches with a wave forecast within about 60 km</p>
            : (
              <>
              {!beaches.some((x) => x.calm) && (
                <p data-testid="calmest-near-me-unsafe" className="mb-3 flex items-start gap-2 rounded-xl border border-[#FF6B6B]/60 bg-[#FF6B6B]/15 px-3 py-2 text-xs font-semibold text-[#FFB4B4]">
                  <AlertTriangle size={15} className="mt-px shrink-0" /> no calm water within ~60 km right now. these are just the calmest
                </p>
              )}
              <span className="block font-mono text-[10px] uppercase tracking-[0.25em] text-[#6EE7B7]">{beaches.some((x) => x.calm) ? "nearest calm beaches" : "calmest within ~60 km"}</span>
              <ul className="mt-2 space-y-2">{beaches.map((x, i) => <SwimRow key={x.slug} b={x} i={i} from={ready ? [me.lat!, me.lon!] : null} />)}</ul>
              <span className="mt-3 block text-[10px] text-[#577390]">straight-line distance. a forecast, not a safety check. always follow local signs</span>
              </>
            )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
