import { BeachSearch } from "../components/BeachSearch";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Loader2, Video, X } from "lucide-react";
import { api } from "../lib/api";
import { usePageMeta } from "../lib/seo";
import { Logo } from "../components/Logo";
import { Cam, WebcamViewer } from "../components/BeachWebcams";

type BeachCam = Cam & { beach_link?: { slug: string; name: string } | null };

const placeOf = (p?: string) => (p ?? "").split(", ").filter((x) => x && x.toLowerCase() !== "unknown").join(", ");
const titleOf = (t: string) => t.replace(/\s*›\s*(north|south|east|west)[\w-]*:?\s*/i, " · ").replace(/\s*·\s*$/, "");

function CamCard({ c, i, onOpen }: { c: BeachCam; i: number; onOpen: () => void }) {
  return (
    <div className="group overflow-hidden rounded-2xl border border-[#1E3A57] bg-[#0B1724] transition-colors hover:border-[#38BDF8]">
      <button data-testid={`explore-cam-${i}`} onClick={onOpen} className="relative block aspect-video w-full overflow-hidden bg-[#102235]">
        <img src={c.preview} alt={`Webcam view: ${c.title}`} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
        <span className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-[#070F18]/80 px-2 py-0.5 font-mono text-[10px] text-[#C9DCEC]">
          {c.live && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#FF6B6B]" />}{c.live ? "live" : "timelapse"}{c.source === "youtube" ? " · youtube" : ""}
        </span>
      </button>
      <div className="p-3">
        <p className="truncate text-sm font-semibold">{titleOf(c.title)}</p>
        <p className="truncate font-mono text-[10px] text-[#8BA2B9]">{placeOf(c.place)}{c.km != null ? ` · ${c.km < 10 ? c.km.toFixed(1) : Math.round(c.km)} km away` : ""}</p>
        {c.beach_link && <Link to={`/beach/${c.beach_link.slug}`} data-testid={`explore-cam-beach-${i}`} className="mt-1 block truncate font-mono text-[10px] text-[#7DD3FC] hover:text-white">tides for {c.beach_link.name} →</Link>}
      </div>
    </div>
  );
}

export default function ExploreCams() {
  usePageMeta("Live beach webcams around the world · Tide", "Watch live webcams looking at beaches around the world, nearest first, with tide times, sea temperature and waves for the beach in view.", "/cams");
  const [cams, setCams] = useState<BeachCam[] | null | undefined>(undefined);
  const [more, setMore] = useState(false);
  const [next, setNext] = useState(0);
  const [loading, setLoading] = useState(false);
  const [country, setCountry] = useState("");
  const live = true;
  const [sun, setSun] = useState<"" | "daylight" | "sunrise" | "sunset">("");
  const daylight = sun === "daylight";
  const [countries, setCountries] = useState<string[]>([]);
  const [open, setOpen] = useState<BeachCam | null>(null);
  const [me, setMe] = useState<[number, number] | null | undefined>(undefined);
  const [near, setNear] = useState(true);
  useEffect(() => {
    if (!navigator.geolocation) { setMe(null); return; }
    navigator.geolocation.getCurrentPosition((p) => setMe([p.coords.latitude, p.coords.longitude]), () => setMe(null), { timeout: 8000, maximumAge: 600000 });
  }, []);
  const [at, setAt] = useState<{ name: string; lat: number; lon: number } | null>(null);
  const from: [number, number] | null = at ? [at.lat, at.lon] : me || null;
  const byDistance = (!!at || near) && !!from && !country;
  useEffect(() => { api<{ countries: { name: string }[] }>("/beach-pages").then((r) => setCountries(r.countries.map((c) => c.name).sort())).catch(() => {}); }, []);
  const req = useRef(0);
  const load = (offset: number, id = ++req.current, got = 0, start = offset) => {
    setLoading(true);
    if (sun === "sunrise" || sun === "sunset") {
      api<{ items: BeachCam[] }>(`/sun-cams?phase=${sun}`).then((r) => { if (id !== req.current) return;
        setCams(r.items.filter((c) => !country || (c.place || "").endsWith(country))); setMore(false); })
        .catch(() => id === req.current && setCams(null)).finally(() => setLoading(false));
      return;
    }
    api<{ items: BeachCam[]; more: boolean }>(`/beach-cams?offset=${offset}${country ? `&country=${encodeURIComponent(country)}` : ""}${live ? "&live=true" : ""}${daylight ? "&daylight=true" : ""}${byDistance && from ? `&lat=${from[0].toFixed(2)}&lon=${from[1].toFixed(2)}` : ""}`)
      .then((r) => {
        if (id !== req.current) return;
        if (byDistance && !offset && !r.items.length && !live) { setNear(false); return; }
        setCams((c) => (offset ? [...(c || []), ...r.items.filter((x) => !(c || []).some((y) => y.id === x.id))] : r.items)); setMore(r.more); setNext(offset + 48);
        if (daylight && r.more && got + r.items.length < 12 && offset - start < 480) load(offset + 48, id, got + r.items.length, start); })
      .catch(() => setCams((c) => (offset ? c : null))).finally(() => setLoading(false));
  };
  useEffect(() => { if (me === undefined) return; setCams(undefined); load(0); }, [country, live, byDistance, me, sun, at]); // eslint-disable-line react-hooks/exhaustive-deps
  const chip = (on: boolean) => `rounded-full border px-3 py-1.5 font-mono text-[11px] transition-colors ${on ? "border-[#38BDF8] bg-[#38BDF8] text-[#070F18]" : "border-[#1E3A57] text-[#C9DCEC] hover:border-[#38BDF8]"}`;
  return (
    <div data-testid="explore-cams-page" className="min-h-screen bg-[#070F18] px-6 py-10 text-[#F0F9FF]">
      <div className="mx-auto max-w-5xl">
        <div className="flex items-center justify-between">
          <Link to="/" aria-label="Back to Tide"><Logo /></Link>
          <Link to="/beaches" className="flex items-center gap-1.5 font-mono text-xs text-[#C9DCEC] hover:text-white"><ArrowLeft size={13} /> all beaches</Link>
        </div>
        <p className="mt-12 flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em] text-[#7DD3FC]"><Video size={13} /> beach cams</p>
        <h1 data-testid="explore-cams-title" className="mt-2 font-display text-4xl font-bold tracking-tight sm:text-5xl">beach webcams</h1>
        <p className="mt-3 max-w-2xl text-sm text-[#C9DCEC]">live webcams around the world{byDistance ? (at ? `, closest to ${at.name} first` : ", closest to you first") : ", most watched first"}. tap one to watch, or jump to the tides for the beach in view</p>
        <div className="relative z-30 mt-6 flex flex-wrap items-center gap-3">
          <BeachSearch small onPick={(b) => { setCountry(""); setSun(""); setAt({ name: b.name, lat: b.lat, lon: b.lon }); }} />
          {at && <button data-testid="explore-cams-beach-clear" onClick={() => setAt(null)} className="flex items-center gap-1.5 rounded-full border border-[#38BDF8] bg-[#38BDF8]/10 px-3 py-1.5 font-mono text-[11px] text-[#7DD3FC] hover:bg-[#38BDF8]/20">
            cams near {at.name} <X size={12} /></button>}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {me && !country && !at && (
            <span className="flex rounded-full border border-[#1E3A57] p-0.5">
              <button data-testid="explore-cams-sort-near" aria-pressed={near} onClick={() => setNear(true)} className={`rounded-full px-3 py-1 font-mono text-[11px] ${near ? "bg-[#38BDF8] text-[#070F18]" : "text-[#C9DCEC]"}`}>nearest first</button>
              <button data-testid="explore-cams-sort-popular" aria-pressed={!near} onClick={() => setNear(false)} className={`rounded-full px-3 py-1 font-mono text-[11px] ${!near ? "bg-[#38BDF8] text-[#070F18]" : "text-[#C9DCEC]"}`}>most watched</button>
            </span>
          )}
          <select data-testid="explore-cams-country" value={country} onChange={(e) => { setCountry(e.target.value); setAt(null); }} aria-label="Country"
            className="rounded-full border border-[#1E3A57] bg-[#0B1724] px-3 py-1.5 font-mono text-[11px] text-[#C9DCEC] outline-none focus:border-[#38BDF8]">
            <option value="">all countries</option>
            {countries.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          {([["daylight", "daylight now"], ["sunrise", "sunrise cams"], ["sunset", "sunset cams"]] as const).map(([k, l]) => (
            <button key={k} data-testid={`explore-cams-${k}`} aria-pressed={sun === k} onClick={() => setSun(sun === k ? "" : k)} className={chip(sun === k)}>{l}</button>))}
        </div>
        {cams === undefined ? <p className="mt-10 flex items-center gap-2 font-mono text-xs text-[#8BA2B9]"><Loader2 size={13} className="animate-spin" /> finding beach cams…</p>
          : cams === null ? <p data-testid="explore-cams-error" className="mt-10 text-sm text-[#8BA2B9]">webcams are out of reach right now · try again later</p>
          : cams.length === 0 ? <p data-testid="explore-cams-empty" className="mt-10 text-sm text-[#8BA2B9]">no webcams found{country ? ` in ${country}` : ""}. try another filter</p>
          : <div data-testid="explore-cams-grid" className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{cams.map((c, i) => <CamCard key={c.id} c={c} i={i} onOpen={() => setOpen(c)} />)}</div>}
        {cams && more && (
          <button data-testid="explore-cams-more" onClick={() => load(next)} disabled={loading}
            className="mt-6 flex items-center gap-2 rounded-full border border-[#1E3A57] px-5 py-2 font-mono text-xs text-[#C9DCEC] hover:border-[#38BDF8] disabled:opacity-50">
            {loading && <Loader2 size={12} className="animate-spin" />} more cams
          </button>
        )}
        <p className="mt-4 font-mono text-[10px] text-[#577390]">webcams provided by <a href="https://www.windy.com/" target="_blank" rel="noreferrer" className="underline hover:text-[#C9DCEC]">windy.com</a> and <a href="https://www.youtube.com/" target="_blank" rel="noreferrer" className="underline hover:text-[#C9DCEC]">YouTube</a> live streams</p>
      </div>
      {open && <WebcamViewer cam={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
