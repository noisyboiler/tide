import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Anchor, Heart } from "lucide-react";
import { googleMapsUrl } from "../lib/maps";
import { DiveCentre } from "../lib/dive";
import { DiveInfo } from "./DiveInfo";
import { api } from "../lib/api";
import { deviceId } from "../lib/device";

interface Wreck { name: string; lat: number; lon: number; km: number; date?: string; kind?: string; depth?: string; story?: string; url?: string; about?: string; dive_centre?: DiveCentre | null }

export function BeachWrecks({ slug, lat, lon }: { slug: string; lat: number; lon: number }) {
  const [items, setItems] = useState<Wreck[] | null>(null);
  useEffect(() => { setItems(null); api<{ items: Wreck[] }>(`/beach-pages/${slug}/wrecks`).then((r) => setItems(r.items)).catch(() => setItems([])); }, [slug]);
  if (!items?.length) return null;
  return (
    <section data-testid="beach-wrecks" className="mt-10 rounded-3xl border border-[#FDBA74]/25 bg-[#0B1724]/80 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em] text-[#FDBA74]"><Anchor size={13} /> shipwrecks nearby</h2>
        <Link to={`/map?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}&z=11`} data-testid="beach-wrecks-map" className="font-mono text-[11px] text-[#7DD3FC] hover:underline">see them on the map →</Link>
      </div>
      <ul className="mt-3 space-y-3">
        {items.map((w, i) => (
          <li key={`${w.lat},${w.lon}`} data-testid={`beach-wreck-${i}`} className="flex gap-4">
            <span className="w-14 shrink-0 font-display text-lg font-bold leading-tight text-[#FDBA74]">{w.date ? w.date.slice(0, 4) : "—"}</span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{w.name.replace(/\s*\(wreck\)$/i, "")}</span>
              <span className="block font-mono text-[10px] text-[#8BA2B9]">{[`${w.km} km away`, w.kind, w.depth && `${w.depth} deep`].filter(Boolean).join(" · ")}</span>
              <DiveInfo depth={w.depth} centre={w.dive_centre} testId={`beach-wreck-dive-${i}`} />
              {(w.story || w.about) && <span className="mt-1 block text-xs leading-relaxed text-[#C9DCEC]">{w.story || w.about}</span>}
              <span className="flex gap-3">
                {w.url && <a href={w.url} target="_blank" rel="noreferrer" className="font-mono text-[10px] text-[#7DD3FC] hover:underline">Wikipedia</a>}
                <a href={googleMapsUrl(w.lat, w.lon)} target="_blank" rel="noreferrer" data-testid={`beach-wreck-google-maps-${i}`} className="font-mono text-[10px] text-[#86EFAC] hover:underline">Google Maps</a>
              </span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[9px] text-[#577390]">wrecks mapped on OpenStreetMap within 20 km</p>
    </section>
  );
}

export function BeautyNominate({ slug, name }: { slug: string; name: string }) {
  const [mine, setMine] = useState<string | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => { api<{ counts: Record<string, number>; mine: string | null }>(`/beautiful-votes?device=${deviceId()}`).then((r) => { setMine(r.mine); setN(r.counts[slug] || 0); }).catch(() => {}); }, [slug]);
  const vote = () => api<{ counts: Record<string, number>; mine: string }>("/beautiful-votes", { method: "POST", json: { slug, device: deviceId() } })
    .then((r) => { setMine(r.mine); setN(r.counts[slug] || 0); }).catch(() => {});
  const on = mine === slug;
  return (
    <section data-testid="beauty-nominate" className="mt-10 flex flex-wrap items-center gap-3">
      <button onClick={vote} disabled={on} data-testid="beauty-nominate-btn"
        className={`flex items-center gap-2 rounded-full border px-4 py-2 text-sm transition-colors ${on ? "border-[#FF6B6B] bg-[#FF6B6B] text-white" : "border-[#1E3A57] bg-[#0B1724]/80 hover:border-[#FF6B6B]"}`}>
        <Heart size={15} fill={on ? "currentColor" : "none"} /> {on ? `you voted ${name} most beautiful` : "vote most beautiful beach"}
      </button>
      <span className="font-mono text-[11px] text-[#8BA2B9]">{n} {n === 1 ? "vote" : "votes"} · one vote each, you can move it any time</span>
    </section>
  );
}
