import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays } from "lucide-react";
import { api } from "../lib/api";
import { requestLocation, useMyLocation } from "../lib/location";
import { BeachEvents } from "./BeachEvents";

interface Near { slug: string; name: string; area: string; km: number }

export function EventsNearMe({ className = "" }: { className?: string }) {
  const me = useMyLocation();
  const [beach, setBeach] = useState<Near | null | undefined>(undefined);
  const ready = me.status === "granted" && me.nameLat !== undefined && me.nameLon !== undefined;
  useEffect(() => {
    if (!ready) return;
    api<{ beach: Near | null }>(`/events-near?lat=${me.nameLat}&lon=${me.nameLon}`).then((r) => setBeach(r.beach)).catch(() => setBeach(null));
  }, [ready, me.nameLat, me.nameLon]);

  if (me.status === "denied" || me.status === "unsupported" || beach === null) return null;
  if (!ready) {
    return (
      <button data-testid="events-near-me-btn" onClick={requestLocation} className={`${className} flex items-center gap-2 rounded-full border border-[#F472B6]/40 bg-[#070F18]/50 px-4 py-2 text-sm text-[#FBCFE8] backdrop-blur-md transition-colors hover:bg-[#F472B6]/10`}>
        <CalendarDays size={14} /> events near me
      </button>
    );
  }
  if (!beach) return null;
  return (
    <div data-testid="events-near-me" className={`${className} max-w-2xl rounded-3xl border border-[#1E3A57]/70 bg-[#070F18]/60 p-4 backdrop-blur-md`}>
      <BeachEvents slug={beach.slug} name={beach.name} className="" title="upcoming events near you" auto />
      <p className="mt-2 text-[10px] text-[#577390]">
        around <Link to={`/beach/${beach.slug}`} data-testid="events-near-me-beach" className="text-[#7DD3FC] hover:underline">{beach.name}</Link>, your nearest beach · {beach.km} km away
      </p>
    </div>
  );
}
