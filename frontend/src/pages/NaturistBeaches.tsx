import { nudeMode } from "../lib/secret";
import { VideoOfWeek } from "../components/NudeVideos";
import { RainbowBadge } from "../components/RainbowBadge";
import { NaturistLeague } from "../components/NaturistLeague";
import { useEffect, useState } from "react";
import { PhotoViewer } from "../components/PhotoViewer";
import { Link } from "react-router-dom";
import { ArrowLeft, Loader2, Navigation } from "lucide-react";
import { api } from "../lib/api";
import { directionsUrl } from "../lib/directions";
import { Logo } from "../components/Logo";
import { NaturistCam } from "../components/NaturistCam";
import { SurpriseButton } from "../components/NaturistPeople";

interface Spot { name: string; lat: number; lon: number; nudism: string; km: number | null; photo?: string; artist?: string; license?: string; slug?: string; lgbtq?: string | null }

const LABEL: Record<string, string> = { designated: "official naturist beach", yes: "naturism allowed", customary: "naturism customary" };

function useNoIndex() {
  useEffect(() => {
    const m = document.querySelector('meta[name="robots"]');
    const was = m?.getAttribute("content");
    m?.setAttribute("content", "noindex, nofollow");
    document.title = "Naturist beaches · Tide";
    return () => { if (was) m?.setAttribute("content", was); };
  }, []);
}

export default function NaturistBeaches() {
  useNoIndex();
  const [items, setItems] = useState<Spot[] | null | undefined>(undefined);
  const [near, setNear] = useState(false);
  const [view, setView] = useState<number | null>(null);
  const [lgbtq, setLgbtq] = useState(false);
  const withPhotos = (items || []).filter((x) => x.photo).map((x) => ({ url: x.photo as string, title: x.name, artist: x.artist, license: x.license }));
  useEffect(() => {
    const load = (q: string) => api<{ items: Spot[]; near: boolean }>(`/naturist-beaches${q}`).then((r) => { setItems(r.items); setNear(r.near); }).catch(() => setItems(null));
    if (!navigator.geolocation) { load(""); return; }
    navigator.geolocation.getCurrentPosition((p) => load(`?lat=${p.coords.latitude.toFixed(2)}&lon=${p.coords.longitude.toFixed(2)}`), () => load(""), { timeout: 8000, maximumAge: 600000 });
  }, []);
  return (
    <div data-testid="naturist-page" className="min-h-screen bg-[#070F18] px-6 py-10 text-[#F0F9FF]">
      {view !== null && view >= 0 && <PhotoViewer pics={withPhotos} index={view} onIndex={setView} onClose={() => setView(null)} />}
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center justify-between">
          <Link to="/" aria-label="Back to Tide"><Logo /></Link>
          <Link to="/" className="flex items-center gap-1.5 font-mono text-xs text-[#C9DCEC] hover:text-white"><ArrowLeft size={13} /> home</Link>
        </div>
        <h1 className="mt-12 font-display text-4xl font-bold tracking-tight sm:text-5xl">naturist beaches</h1>
        <p className="mt-3 text-sm text-[#C9DCEC]">{near ? "the nearest naturist beaches to you" : "official naturist beaches across Europe"} where OpenStreetMap says clothing is optional. rules change, follow local signs and be respectful</p>
        {nudeMode() && <div className="mt-6"><VideoOfWeek /></div>}
        <div className="mt-5"><SurpriseButton testId="naturist-surprise" /></div>
        {items === undefined ? <p className="mt-8 flex items-center gap-2 font-mono text-xs text-[#8BA2B9]"><Loader2 size={13} className="animate-spin" /> looking…</p>
          : items === null ? <p data-testid="naturist-error" className="mt-8 text-sm text-[#8BA2B9]">out of reach right now · try again later</p>
          : !items.length ? <p data-testid="naturist-empty" className="mt-8 text-sm text-[#8BA2B9]">no naturist beaches mapped near you</p>
          : <><button data-testid="naturist-lgbtq-filter" onClick={() => setLgbtq(!lgbtq)} aria-pressed={lgbtq}
              className={`mt-6 rounded-full border px-3 py-1.5 font-mono text-[11px] transition-colors ${lgbtq ? "border-transparent bg-gradient-to-r from-[#F87171] via-[#FBBF24] to-[#818CF8] text-[#070F18]" : "border-[#1E3A57] text-[#C9DCEC] hover:border-[#FDBA74]"}`}>
              LGBTQ+ friendly only{lgbtq ? ` · ${items.filter((x) => x.lgbtq).length}` : ""}</button>
            {lgbtq && !items.some((x) => x.lgbtq) && <p data-testid="naturist-lgbtq-empty" className="mt-3 text-sm text-[#8BA2B9]">none of these beaches are known as LGBTQ+ friendly yet · rate a beach on the map to tell others</p>}
            <ul className="mt-4 space-y-2">{items.filter((x) => !lgbtq || x.lgbtq).map((s, i) => (
            <li key={`${s.lat}${s.lon}`} data-testid={`naturist-beach-${i}`} className="flex items-center gap-3 rounded-2xl border border-[#1E3A57] bg-[#0B1724] px-3 py-3">
              {s.photo ? <figure className="shrink-0"><button type="button" onClick={() => setView(withPhotos.findIndex((x) => x.url === s.photo))} aria-label="Open photo full screen"><img src={s.photo} alt={`${s.name}${s.artist ? `, photo by ${s.artist}` : ""}`} loading="lazy" data-testid={`naturist-photo-${i}`} className="h-20 w-28 cursor-zoom-in rounded-xl object-cover sm:h-24 sm:w-36" /></button>
                {s.artist && <figcaption className="mt-1 max-w-28 truncate font-mono text-[9px] text-[#5C7690] sm:max-w-36">© {s.artist}</figcaption>}</figure>
                : <span className="h-20 w-28 shrink-0 rounded-xl bg-[#0E1E2E] sm:h-24 sm:w-36" />}
              <span className="min-w-0 flex-1">
                {s.slug ? <Link to={`/beach/${s.slug}`} data-testid={`naturist-beach-link-${i}`} className="block truncate font-semibold hover:text-[#FDBA74]">{s.name}</Link>
                  : <span className="block truncate font-semibold">{s.name}</span>}
                <span className="block font-mono text-[10px] text-[#8BA2B9]">{LABEL[s.nudism] || "naturism allowed"}{s.km != null ? ` · ${s.km} km` : ""}</span>
                {s.lgbtq && <span className="mt-1 block"><RainbowBadge source={s.lgbtq} testId={`naturist-lgbtq-${i}`} /></span>}
              </span>
              <NaturistCam lat={s.lat} lon={s.lon} testId={`naturist-cam-${i}`} />
              <a href={directionsUrl(s.lat, s.lon, s.name)} target="_blank" rel="noreferrer" data-testid={`naturist-directions-${i}`} className="flex items-center gap-1 rounded-full border border-[#1E3A57] px-3 py-1.5 font-mono text-[11px] text-[#7DD3FC] hover:border-[#38BDF8]"><Navigation size={11} /> directions</a>
            </li>
          ))}</ul></>}
        <NaturistLeague />
      </div>
    </div>
  );
}
