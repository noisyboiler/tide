import { useEffect, useState } from "react";
import { Bus, CircleParking, Navigation } from "lucide-react";
import { api } from "../lib/api";
import { directionsUrl } from "../lib/directions";

interface Spot { name: string | null; lat: number; lon: number; km: number; fee?: string | null; capacity?: string | null }
interface Access { parking: Spot[]; bus: Spot[] }

const walk = (km: number) => Math.max(1, Math.round((km * 1.3) / 4.8 * 60));
const feeText = (f?: string | null) => (!f ? null : /^(no|free)$/i.test(f) ? "free" : /^yes$/i.test(f) ? "paid" : f.toLowerCase());

function List({ title, Icon, items, kind, colour }: { title: string; Icon: typeof Bus; items: Spot[]; kind: string; colour: string }) {
  return (
    <div>
      <h3 className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em]" style={{ color: colour }}><Icon size={13} /> {title}</h3>
      {items.length ? (
        <ul className="mt-2 space-y-1.5">
          {items.map((p, i) => (
            <li key={`${p.lat},${p.lon}`}>
              <a href={directionsUrl(p.lat, p.lon, p.name || title)} target="_blank" rel="noreferrer" data-testid={`beach-${kind}-${i}`}
                className="group flex items-center justify-between gap-3 rounded-xl border border-[#1E3A57] bg-[#070F18]/60 px-3 py-2 transition-colors hover:border-[#38BDF8]">
                <span className="min-w-0">
                  <span className="block truncate text-sm">{p.name || (kind === "parking" ? "car park" : "bus stop")}</span>
                  <span className="font-mono text-[10px] text-[#8BA2B9]">{[`${walk(p.km)} min walk to the beach`, kind === "parking" ? feeText(p.fee) : null, p.capacity ? `${p.capacity} spaces` : null].filter(Boolean).join(" · ")}</span>
                </span>
                <Navigation size={13} className="shrink-0 text-[#577390] group-hover:text-[#7DD3FC]" />
              </a>
            </li>
          ))}
        </ul>
      ) : <p className="mt-2 text-xs text-[#8BA2B9]">none mapped close by</p>}
    </div>
  );
}

export function BeachAccess({ slug }: { slug: string }) {
  const [a, setA] = useState<Access | null>(null);
  useEffect(() => { setA(null); api<Access>(`/beach-pages/${slug}/access`).then(setA).catch(() => {}); }, [slug]);
  if (!a || (!a.parking.length && !a.bus.length)) return null;
  return (
    <section data-testid="beach-access" className="mt-10 rounded-3xl border border-[#1E3A57] bg-[#0B1724]/80 p-5">
      <h2 className="font-mono text-xs uppercase tracking-[0.25em] text-[#7DD3FC]">getting there</h2>
      <div className="mt-4 grid gap-6 sm:grid-cols-2">
        <List title="car parks" Icon={CircleParking} items={a.parking} kind="parking" colour="#93C5FD" />
        <List title="bus stops" Icon={Bus} items={a.bus} kind="bus" colour="#FCD34D" />
      </div>
      <p className="mt-3 text-[10px] text-[#577390]">from OpenStreetMap. walking times are rough; check fees, opening hours and timetables locally</p>
    </section>
  );
}
