import { useEffect, useState } from "react";
import { Accessibility, Dog, Bus, CircleParking, Coffee, LifeBuoy, Navigation, ShowerHead, Toilet } from "lucide-react";
import { api } from "../lib/api";
import { directionsUrl } from "../lib/directions";

interface Spot { name: string | null; lat: number; lon: number; km: number; fee?: string | null; capacity?: string | null; wheelchair?: string | null; hours?: string | null }
interface Access { parking: Spot[]; bus: Spot[]; toilets?: Spot[]; showers?: Spot[]; cafes?: Spot[]; lifeguards?: Spot[];
  dogs?: { rule?: string | null; when?: string | null; note?: string | null };
  accessibility?: { step_free: string | false; beach_wheelchair: boolean; accessible_toilets: number; accessible_parking: number; note?: string | null } }

const walk = (km: number) => Math.max(1, Math.round((km * 1.3) / 4.8 * 60));
const feeText = (f?: string | null) => (!f ? null : /^(no|free)$/i.test(f) ? "free" : /^yes$/i.test(f) ? "paid" : f.toLowerCase());

function List({ title, Icon, items, kind, colour }: { title: string; Icon: typeof Bus; items: Spot[]; kind: string; colour: string }) {
  const [all, setAll] = useState(false);
  return (
    <div className="min-w-0">
      <h3 className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em]" style={{ color: colour }}><Icon size={13} /> {title}</h3>
      {items.length ? (
        <ul className="mt-2 space-y-1.5">
          {(all ? items : items.slice(0, 3)).map((p, i) => (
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
      ) : null}
      {items.length > 3 && (
        <button data-testid={`beach-${kind}-toggle`} onClick={() => setAll(!all)} className="mt-1.5 min-h-9 font-mono text-[11px] hover:underline" style={{ color: colour }}>{all ? "show fewer" : `show all ${items.length}`}</button>
      )}
      {!items.length && <p className="mt-2 text-xs text-[#8BA2B9]">none mapped close by</p>}
    </div>
  );
}

function Facility({ label, Icon, items, kind }: { label: string; Icon: typeof Bus; items?: Spot[]; kind: string }) {
  const near = items?.[0];
  return (
    <div data-testid={`beach-facility-${kind}`} className={`flex items-start gap-2 rounded-xl border p-3 ${near ? "border-[#1E3A57] bg-[#070F18]/60" : "border-dashed border-[#1E3A57]/60 opacity-60"}`}>
      <Icon size={16} className={near ? "mt-0.5 shrink-0 text-[#6EE7B7]" : "mt-0.5 shrink-0 text-[#577390]"} />
      <span className="min-w-0 text-xs">
        <span className="block font-semibold">{label}</span>
        {near ? (
          <a href={directionsUrl(near.lat, near.lon, near.name || label)} target="_blank" rel="noreferrer" className="block truncate text-[#C9DCEC] hover:text-white">
            {near.name ? `${near.name} · ` : ""}{walk(near.km)} min walk{items!.length > 1 ? ` · +${items!.length - 1} more` : ""}{near.wheelchair === "yes" || near.wheelchair === "designated" ? " · wheelchair friendly" : ""}
          </a>
        ) : <span className="text-[#8BA2B9]">none mapped nearby</span>}
      </span>
    </div>
  );
}

function AccessBadges({ a }: { a: NonNullable<Access["accessibility"]> }) {
  const marks = [
    a.step_free && { k: "step-free", t: a.step_free === "limited" ? "partly step-free" : "step-free access" },
    a.beach_wheelchair && { k: "wheelchair", t: "beach wheelchairs" },
    a.accessible_toilets > 0 && { k: "toilets", t: `${a.accessible_toilets} accessible toilet${a.accessible_toilets > 1 ? "s" : ""}` },
    a.accessible_parking > 0 && { k: "parking", t: "disabled parking" },
  ].filter(Boolean) as { k: string; t: string }[];
  return (
    <div data-testid="beach-accessibility" className="mt-4 flex flex-wrap items-center gap-2">
      <span className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-[#C4B5FD]"><Accessibility size={13} /> accessibility</span>
      {marks.length ? marks.map((m) => <span key={m.k} data-testid={`beach-access-${m.k}`} className="rounded-full border border-[#C4B5FD]/50 bg-[#C4B5FD]/10 px-2.5 py-1 text-[11px] text-[#DDD6FE]">{m.t}</span>)
        : <span className="text-xs text-[#8BA2B9]">no step-free access, beach wheelchairs or accessible toilets are mapped here yet</span>}
      {a.note && <span className="w-full text-[11px] text-[#C9DCEC]">{a.note}</span>}
    </div>
  );
}

const DOGS: Record<string, string> = { yes: "dogs welcome", leashed: "dogs on a lead", designated: "dog beach", unleashed: "dogs off the lead allowed", no: "no dogs" };

function DogRule({ d }: { d: NonNullable<Access["dogs"]> }) {
  const rule = d.rule ? DOGS[d.rule] || `dogs: ${d.rule}` : null;
  return (
    <div data-testid="beach-dogs" className="mt-3 flex flex-wrap items-center gap-2">
      <span className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-[#FDBA74]"><Dog size={13} /> dogs</span>
      {rule || d.when ? (
        <>
          {rule && <span data-testid="beach-dogs-rule" className={`rounded-full border px-2.5 py-1 text-[11px] ${d.rule === "no" ? "border-[#FF6B6B]/50 bg-[#FF6B6B]/10 text-[#FFB4B4]" : "border-[#FDBA74]/50 bg-[#FDBA74]/10 text-[#FED7AA]"}`}>{rule}</span>}
          {d.when && <span data-testid="beach-dogs-when" className="rounded-full border border-[#FDBA74]/40 px-2.5 py-1 font-mono text-[10px] text-[#FED7AA]">when: {d.when}</span>}
          {d.note && <span className="w-full text-[11px] text-[#C9DCEC]">{d.note}</span>}
        </>
      ) : <span className="text-xs text-[#8BA2B9]">dog rules aren't mapped for this beach. check the signs, many beaches ban dogs in summer</span>}
    </div>
  );
}

export function BeachAccess({ slug }: { slug: string }) {
  const [a, setA] = useState<Access | null>(null);
  useEffect(() => { setA(null); api<Access>(`/beach-pages/${slug}/access`).then(setA).catch(() => {}); }, [slug]);
  if (!a) return null;
  return (
    <section data-testid="beach-access" className="mt-10 rounded-3xl border border-[#1E3A57] bg-[#0B1724]/80 p-5">
      <h2 className="font-mono text-xs uppercase tracking-[0.25em] text-[#7DD3FC]">getting there and facilities</h2>
      <div className="mt-4 grid gap-2 sm:grid-cols-4">
        <Facility label="toilets" Icon={Toilet} items={a.toilets} kind="toilets" />
        <Facility label="showers" Icon={ShowerHead} items={a.showers} kind="showers" />
        <Facility label="cafés" Icon={Coffee} items={a.cafes} kind="cafes" />
        <Facility label="lifeguards" Icon={LifeBuoy} items={a.lifeguards} kind="lifeguards" />
      </div>
      {a.accessibility && <AccessBadges a={a.accessibility} />}
      {a.dogs && <DogRule d={a.dogs} />}
      <div className="mt-4 grid gap-6 sm:grid-cols-2">
        <List title="car parks" Icon={CircleParking} items={a.parking} kind="parking" colour="#93C5FD" />
        <List title="bus stops" Icon={Bus} items={a.bus} kind="bus" colour="#FCD34D" />
      </div>
      <p className="mt-3 text-[10px] text-[#577390]">from OpenStreetMap, which can be incomplete. walking times are rough; lifeguard cover is often seasonal. check fees, opening hours and timetables locally</p>
    </section>
  );
}
