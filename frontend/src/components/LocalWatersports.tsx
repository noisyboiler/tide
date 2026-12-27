import { useEffect, useState } from "react";
import { Anchor, ExternalLink, LocateFixed, MapPin, Phone } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { requestLocation, useMyLocation } from "../lib/location";
import { ListedSchools, ListSchoolForm } from "./SchoolListings";

interface Place { name: string; kind: string; km: number; website?: string | null; phone?: string | null }
interface Near { beach: { slug: string; name: string; area: string; km: number } | null; conditions?: { ratings: Record<string, number>; wind: number; wave: number | null }; places?: { items: Place[]; error?: string } }
const WORDS = ["", "poor", "fair", "ok", "good", "great"];
const COL = ["", "#F87171", "#FB923C", "#FBBF24", "#86EFAC", "#4ADE80"];

function Places({ items, error }: { items: Place[]; error?: string }) {
  if (!items.length) return <p data-testid="local-ws-none" className="mt-2 text-sm text-[#8BA2B9]">{error || "no watersports clubs or hire places are mapped within 15 km yet"}</p>;
  return (
    <ul data-testid="local-ws-places" className="mt-3 grid gap-2 sm:grid-cols-2">{items.map((p, i) => (
      <li key={p.name} data-testid={`local-ws-place-${i}`} className="rounded-2xl border border-[#1E3A57] bg-[#070F18]/60 px-3 py-2">
        {p.website ? <a href={p.website} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-sm font-semibold text-white hover:text-[#7DD3FC]">{p.name} <ExternalLink size={11} /></a>
          : <a href={`https://www.google.com/maps/search/${encodeURIComponent(p.name)}`} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-white hover:text-[#7DD3FC]">{p.name}</a>}
        <span className="block font-mono text-[10px] text-[#8BA2B9]">{p.kind} · {p.km} km{p.phone && <> · <a href={`tel:${p.phone}`} className="inline-flex items-center gap-0.5 text-[#7DD3FC]"><Phone size={9} />{p.phone}</a></>}</span>
      </li>))}</ul>
  );
}

function Ratings({ r }: { r: Record<string, number> }) {
  return (
    <p data-testid="local-ws-ratings" className="mt-3 flex flex-wrap gap-1.5">{Object.entries(r).sort((a, b) => b[1] - a[1]).map(([k, v]) => (
      <span key={k} data-testid={`local-ws-rating-${k}`} className="rounded-full border px-2.5 py-0.5 font-mono text-[11px]" style={{ borderColor: `${COL[v]}66`, color: COL[v] }}>{k} · {WORDS[v]}</span>))}</p>
  );
}

const shell = "rounded-3xl border border-[#38BDF8]/25 bg-[#0B1724]/75 p-4 backdrop-blur-md";
const head = (t: string) => <h2 className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#7DD3FC]"><Anchor size={12} /> {t}</h2>;

export function LocalWatersports({ slug, name }: { slug: string; name: string }) {
  const [d, setD] = useState<{ items: Place[]; error?: string } | null>(null);
  useEffect(() => { setD(null); api<{ items: Place[]; error?: string }>(`/beach-pages/${slug}/watersports-places`).then(setD).catch(() => setD({ items: [] })); }, [slug]);
  if (!d) return null;
  return (
    <section data-testid="local-watersports" className={`mt-4 ${shell}`}>
      {head("local watersports")}
      <p className="mt-1 text-xs text-[#8BA2B9]">clubs, schools, dive centres and kayak, paddleboard and boat hire within 15 km</p>
      <ListedSchools slug={slug} ws />
      <Places items={d.items} error={d.error} />
      <ListSchoolForm slug={slug} name={name} ws />
      <p className="mt-2 text-[10px] text-[#577390]">places from © OpenStreetMap contributors · check opening times before you go</p>
    </section>
  );
}

const lastBeach = () => { try { return (JSON.parse(localStorage.getItem("tide-recent") || "[]")[0] || null) as { lat?: number; lon?: number; name?: string } | null; } catch { return null; } };

export function HomeLocalWatersports({ className = "" }: { className?: string }) {
  const me = useMyLocation();
  const [d, setD] = useState<Near | null>(null);
  const last = lastBeach();
  const lat = me.lat ?? last?.lat, lon = me.lon ?? last?.lon;
  useEffect(() => { if (lat === undefined || lon === undefined) return; api<Near>(`/watersports-near?lat=${lat}&lon=${lon}`).then(setD).catch(() => {}); }, [lat, lon]);
  return (
    <section data-testid="home-local-watersports" className={`${className} ${shell}`}>
      {head("local watersports")}
      {lat === undefined ? (
        <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-[#C9DCEC]">see today's conditions and watersports clubs and hire near you
          <button data-testid="local-ws-locate" onClick={requestLocation} className="inline-flex items-center gap-1 rounded-full bg-[#38BDF8] px-3 py-1 font-mono text-[11px] font-semibold text-[#070F18] hover:bg-[#7DD3FC]"><LocateFixed size={12} /> use my location</button>
        </div>
      ) : !d ? <p className="mt-2 text-sm text-[#8BA2B9]">finding watersports near you…</p>
        : !d.beach ? <p className="mt-2 text-sm text-[#8BA2B9]">no beaches within 40 km of you yet</p> : (
          <>
            <p className="mt-1 flex items-center gap-1 text-sm text-[#C9DCEC]"><MapPin size={13} className="text-[#FF6B6B]" />
              today at <Link data-testid="local-ws-beach" to={`/beach/${d.beach.slug}`} className="text-[#7DD3FC] hover:underline">{d.beach.name}</Link>
              <span className="font-mono text-[10px] text-[#577390]">{d.beach.km} km from {me.lat !== undefined ? "you" : "your last beach"}</span></p>
            {d.conditions && <Ratings r={d.conditions.ratings} />}
            <Places items={(d.places?.items || []).slice(0, 6)} error={d.places?.error} />
            <p className="mt-2 text-[10px] text-[#577390]">ratings from today's wind and wave forecast · places from © OpenStreetMap contributors</p>
          </>
        )}
    </section>
  );
}
