import { RainbowBadge, rainbowPinHtml } from "./RainbowBadge";
import { PhotoViewer } from "./PhotoViewer";
import { NaturistPeople } from "./NaturistPeople";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import L from "leaflet";
import { CircleMarker, Marker, Tooltip, useMap, useMapEvents } from "react-leaflet";
import { Navigation, X } from "lucide-react";
import { api } from "../lib/api";
import { directionsUrl } from "../lib/directions";
import { NaturistCam } from "./NaturistCam";
import { tidesFor, Tides } from "../lib/tides";

const deviceId = () => {
  let id = localStorage.getItem("tide-device");
  if (!id) { id = crypto.randomUUID(); localStorage.setItem("tide-device", id); }
  return id;
};

function CardTides({ lat, lon }: { lat: number; lon: number }) {
  const [t, setT] = useState<Tides | null | undefined>(undefined);
  useEffect(() => { setT(undefined); tidesFor(lat, lon).then(setT); }, [lat, lon]);
  if (t === undefined) return <p className="mt-2 font-mono text-[10px] text-[#577390]">checking today's tides…</p>;
  if (!t?.events.length) return null;
  return (
    <p data-testid="map-naturist-card-tides" className="mt-2 flex flex-wrap gap-x-3 font-mono text-[11px] text-[#C9DCEC]">
      {t.events.map((e) => <span key={e.time}><span className={e.type === "high" ? "text-[#7DD3FC]" : "text-[#FDBA74]"}>{e.type === "high" ? "↑ high" : "↓ low"}</span> {e.time}</span>)}
      <span className="text-[#577390]">{t.timezone}</span>
    </p>
  );
}

function Stars({ label, value, onPick, testId }: { label: string; value: number; onPick: (n: number) => void; testId: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="w-16 font-mono text-[10px] text-[#8BA2B9]">{label}</span>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} data-testid={`${testId}-${n}`} onClick={() => onPick(n)} aria-label={`${label} ${n} of 5`}
          className={`text-base leading-none transition-transform hover:scale-125 ${n <= value ? "text-[#FDBA74]" : "text-[#1E3A57]"}`}>★</button>
      ))}
    </span>
  );
}

function CardRating({ s }: { s: NudeSpot }) {
  const [avg, setAvg] = useState<Rating | undefined>(s.rating);
  const [mine, setMine] = useState(() => JSON.parse(localStorage.getItem(`tide-nude-${s.key}`) || "null") as { quiet: number; respect: number } | null);
  const [draft, setDraft] = useState<{ quiet: number; respect: number; lgbtq?: boolean }>({ quiet: mine?.quiet || 0, respect: mine?.respect || 0 });
  useEffect(() => { setAvg(s.rating); }, [s]);
  const send = (next: { quiet: number; respect: number; lgbtq?: boolean }) => {
    setDraft(next);
    if (!next.quiet || !next.respect) return;
    api<Rating>("/naturist-ratings", { method: "POST", json: { key: s.key, device: deviceId(), ...next } })
      .then((r) => { setAvg(r); setMine(next); localStorage.setItem(`tide-nude-${s.key}`, JSON.stringify(next)); }).catch(() => {});
  };
  return (
    <div data-testid="map-naturist-card-rating" className="mt-3 rounded-2xl border border-[#1E3A57] p-3">
      <p className="font-mono text-[10px] text-[#C9DCEC]">{avg ? <>quiet <b className="text-[#FDBA74]">{avg.quiet}</b>/5 · respectful <b className="text-[#FDBA74]">{avg.respect}</b>/5 · {avg.n} {avg.n === 1 ? "visitor" : "visitors"}</> : "no ratings yet, be the first"}</p>
      <div className="mt-2 space-y-1">
        <Stars label="quiet" value={draft.quiet} onPick={(n) => send({ ...draft, quiet: n })} testId="rate-quiet" />
        <Stars label="respectful" value={draft.respect} onPick={(n) => send({ ...draft, respect: n })} testId="rate-respect" />
        <p className="flex items-center gap-1.5 font-mono text-[10px] text-[#C9DCEC]">LGBTQ+ friendly?
          {([["yes", true], ["no", false]] as const).map(([l, v]) => <button key={l} data-testid={`rate-lgbtq-${l}`} onClick={() => send({ ...draft, lgbtq: v })}
            className={`rounded-full px-2 py-0.5 ${draft.lgbtq === v ? "bg-[#FDBA74] text-[#070F18]" : "border border-[#1E3A57] hover:border-[#FDBA74]"}`}>{l}</button>)}</p>
      </div>
      {mine && <p data-testid="map-naturist-card-rated" className="mt-1 font-mono text-[9px] text-[#577390]">thanks, your rating is saved · tap to change</p>}
    </div>
  );
}

export interface Rating { quiet: number; respect: number; n: number }
export interface NudeSpot { name: string; lat: number; lon: number; nudism: string; km: number | null; photo?: string; artist?: string; license?: string; slug?: string; key: string; rating?: Rating; lgbtq?: string | null }

const LABEL: Record<string, string> = { designated: "official naturist beach", yes: "naturism allowed", customary: "naturism customary" };
const pin = L.divIcon({ className: "", iconSize: [24, 24], iconAnchor: [12, 12], html: '<span class="tide-acc" style="background:#FDBA74;font:700 11px monospace;color:#070F18">N</span>' });
const rainbowPin = L.divIcon({ className: "", iconSize: [24, 24], iconAnchor: [12, 12], html: rainbowPinHtml });

type WorldSpot = Omit<NudeSpot, "key" | "km">;

export function NaturistLayer({ onCount, onPick }: { onCount: (n: number | null) => void; onPick: (s: NudeSpot) => void }) {
  const map = useMap();
  const [spots, setSpots] = useState<WorldSpot[]>([]);
  const [zoom, setZoom] = useState(() => map.getZoom());
  const [view, setView] = useState(() => map.getBounds().pad(0.3));
  useMapEvents({ moveend: () => { setZoom(map.getZoom()); setView(map.getBounds().pad(0.3)); } });
  useEffect(() => {
    onCount(null);
    api<{ items: WorldSpot[] }>("/naturist-world").then((r) => { setSpots(r.items); onCount(r.items.length); }).catch(() => onCount(0));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const navigate = useNavigate();
  const pick = (s: WorldSpot) => {
    if (s.slug) { navigate(`/beach/${s.slug}`); return; }
    api<NudeSpot>(`/naturist-spot?lat=${s.lat}&lon=${s.lon}&name=${encodeURIComponent(s.name)}&nudism=${s.nudism || "yes"}`)
      .then((d) => (d.slug ? navigate(`/beach/${d.slug}`) : onPick(d))).catch(() => onPick({ ...s, km: null, key: "" }));
  };
  return (
    <>
      {spots.filter((s) => zoom < 8 || view.contains([s.lat, s.lon])).map((s, i) => zoom >= 8
        ? <Marker key={`${s.lat},${s.lon}`} position={[s.lat, s.lon]} icon={s.lgbtq ? rainbowPin : pin} zIndexOffset={s.lgbtq ? 750 : 700} eventHandlers={{ click: () => pick(s) }}>
            <Tooltip direction="top" offset={[0, -12]} className="tide-tip"><span data-testid={`map-naturist-pin-${i}`} className="font-mono text-[11px]"><b>{s.name}</b><br />tap to open the beach page</span></Tooltip>
          </Marker>
        : <CircleMarker key={`${s.lat},${s.lon}`} center={[s.lat, s.lon]} radius={zoom <= 4 ? 6 : 8} eventHandlers={{ click: () => pick(s) }}
            pathOptions={{ color: s.lgbtq ? "#E879F9" : "#070F18", weight: s.lgbtq ? 3 : 2, fillColor: s.lgbtq ? "#FFED00" : "#FDBA74", fillOpacity: 0.95 }}>
            <Tooltip direction="top" offset={[0, -6]} className="tide-tip"><span className="font-mono text-[11px]"><b>{s.name}</b><br />tap to open the beach page</span></Tooltip>
          </CircleMarker>)}
    </>
  );
}

export function NaturistCard({ s, onClose }: { s: NudeSpot; onClose: () => void }) {
  const [view, setView] = useState(false);
  return (
    <div className="absolute bottom-24 left-1/2 z-[1100] w-[min(360px,92vw)] -translate-x-1/2 sm:bottom-auto sm:left-auto sm:right-4 sm:top-20 sm:translate-x-0">
    <div data-testid="map-naturist-card" className="tide-rise relative overflow-hidden rounded-3xl border border-[#FDBA74]/40 bg-[#070F18]/95 backdrop-blur-xl">
      <button onClick={onClose} data-testid="map-naturist-card-close" aria-label="Close" className="absolute right-3 top-3 z-10 rounded-full bg-[#070F18]/80 p-1.5 text-[#C9DCEC] hover:text-white"><X size={14} /></button>
      {s.photo ? <figure>
          <button type="button" onClick={() => setView(true)} aria-label="Open photo full screen" className="block w-full"><img src={s.photo} alt={`${s.name}${s.artist ? `, photo by ${s.artist}` : ""}`} data-testid="map-naturist-card-photo" className="aspect-[16/9] w-full cursor-zoom-in object-cover" /></button>
          {view && <PhotoViewer pics={[{ url: s.photo, title: s.name, artist: s.artist, license: s.license }]} index={0} onIndex={() => {}} onClose={() => setView(false)} />}
          {s.artist && <figcaption className="px-4 pt-1 font-mono text-[9px] text-[#5C7690]">© {s.artist}{s.license ? `, ${s.license}` : ""} · Wikimedia Commons</figcaption>}
        </figure>
        : <div className="h-10" />}
      <div className="p-4 pt-2">
        <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-[#FDBA74]">{LABEL[s.nudism] || "naturism allowed"}</p>
        {s.slug ? <Link to={`/beach/${s.slug}`} data-testid="map-naturist-card-name" className="mt-0.5 block font-display text-lg font-semibold leading-snug hover:text-[#FDBA74]">{s.name} →</Link>
          : <p data-testid="map-naturist-card-name" className="mt-0.5 font-display text-lg font-semibold leading-snug">{s.name}</p>}
        {s.lgbtq && <span className="mt-1 block"><RainbowBadge source={s.lgbtq} testId="map-naturist-card-rainbow" /></span>}
        <CardTides lat={s.lat} lon={s.lon} />
        <NaturistPeople lat={s.lat} lon={s.lon} name={s.name} town="" testId="map-naturist-people" />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <NaturistCam lat={s.lat} lon={s.lon} testId="map-naturist-card-cam" />
          <a href={directionsUrl(s.lat, s.lon, s.name)} target="_blank" rel="noreferrer" data-testid="map-naturist-card-directions" className="flex items-center gap-1 rounded-full border border-[#1E3A57] px-3 py-1.5 font-mono text-[11px] text-[#7DD3FC] hover:border-[#38BDF8]"><Navigation size={11} /> directions</a>
          {s.slug && <Link to={`/beach/${s.slug}`} data-testid="map-naturist-card-beach" className="rounded-full border border-[#1E3A57] px-3 py-1.5 font-mono text-[11px] text-[#C9DCEC] hover:border-[#FDBA74]">tides & beach →</Link>}
        </div>
        {s.key && <CardRating key={s.key} s={s} />}
        <p className="mt-3 text-[11px] text-[#8BA2B9]">rules change, follow local signs and be respectful</p>
      </div>
    </div>
    </div>
  );
}

export function NaturistTop({ onPick }: { onPick: (s: NudeSpot) => void }) {
  const [top, setTop] = useState<NudeSpot[]>([]);
  const [open, setOpen] = useState(true);
  useEffect(() => { api<{ items: NudeSpot[] }>("/naturist-top").then((r) => setTop(r.items)).catch(() => {}); }, []);
  if (!top.length) return null;
  return (
    <div data-testid="naturist-top" className="absolute left-4 top-16 z-[1000] w-[min(260px,70vw)] rounded-2xl border border-[#FDBA74]/30 bg-[#070F18]/85 p-3 backdrop-blur-xl">
      <button data-testid="naturist-top-toggle" onClick={() => setOpen(!open)} className="flex w-full items-center justify-between font-mono text-[10px] uppercase tracking-[0.2em] text-[#FDBA74]">
        top rated <span className="text-[#8BA2B9]">{open ? "−" : "+"}</span>
      </button>
      {open && <ol className="mt-2 space-y-1">
        {top.map((s, i) => (
          <li key={s.key}>
            <button data-testid={`naturist-top-${i}`} onClick={() => { onPick(s); api<NudeSpot>(`/naturist-spot?lat=${s.lat}&lon=${s.lon}&name=${encodeURIComponent(s.name)}&nudism=${s.nudism || "yes"}`).then(onPick).catch(() => {}); }} className="flex w-full items-baseline gap-2 rounded-lg px-1.5 py-1 text-left text-xs hover:bg-[#0B1724]">
              <span className="font-mono text-[10px] text-[#577390]">{i + 1}</span>
              <span className="min-w-0 flex-1 truncate text-[#F0F9FF]">{s.name}</span>
              {s.rating && <span className="shrink-0 font-mono text-[10px] text-[#FDBA74]">★ {((s.rating.quiet + s.rating.respect) / 2).toFixed(1)}</span>}
            </button>
          </li>
        ))}
      </ol>}
    </div>
  );
}
