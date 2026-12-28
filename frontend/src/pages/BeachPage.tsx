import { NudeVideos } from "../components/NudeVideos";
import { BeachRainbow } from "../components/RainbowBadge";
import { LocalWatersports } from "../components/LocalWatersports";
import { Watersports } from "../components/Watersports";
import { SwellWeek } from "../components/SwellWeek";
import { BeachSewageReports } from "../components/SewageReports";
import { BookingLink } from "../components/BookingLink";
import { SunsetCountdown } from "../components/SunsetCountdown";
import { FavouriteButton, rememberBeach } from "../components/RecentBeaches";
import { VisitorPhotoUpload } from "../components/VisitorPhotoUpload";
import { SavedLabel } from "../components/SavedLabel";
import { BeachWrecks, BeautyNominate } from "../components/BeachWrecks";
import { BeachHistory } from "../components/BeachHistory";
import { BeachNews, BeachSocial } from "../components/BeachSocialNews";
import { NaturistCam } from "../components/NaturistCam";
import { nudeMode } from "../lib/secret";
import { useEffect, useRef, useState } from "react";
import { SafetyBadge } from "../components/SafetyBadge";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Droplets, MapPin, Waves } from "lucide-react";
import { api, mediaUrl, Scene } from "../lib/api";
import { BeachWater } from "../components/BeachWater";
import { NaturistPeople } from "../components/NaturistPeople";
import { BeachNature } from "../components/BeachNature";
import { WildlifeSeason } from "../components/WildlifeSeason";
import { useAuth } from "../lib/auth";
import { usePageMeta } from "../lib/seo";
import { tidesFor } from "../lib/tides";
import { Logo } from "../components/Logo";
import { PhotoMap, formatCoords } from "../components/PhotoMap";
import { TideCurve } from "../components/TideCurve";
import { BestSwimTime } from "../components/BestSwimTime";
import { BeachWaves } from "../components/BeachWaves";
import { TideLoader } from "../components/TideLoader";
import { Lightbox } from "../components/Lightbox";
import { NaturistNearby } from "../components/NaturistNearby";
import { BeachNameStory } from "../components/BeachNameStory";
import { NearbyBeaches } from "../components/NearbyBeaches";
import { CalmerNearby } from "../components/CalmerNearby";
import { BeachWebcams, NearestCam } from "../components/BeachWebcams";
import { SunTimes } from "../components/SunTimes";
import { MoonTides } from "../components/MoonTides";
import { AuroraCard } from "../components/AuroraCard";
import { SwimRankBadge } from "../components/SwimRankBadge";
import { BeachFood } from "../components/BeachFood";
import { BeachWalks } from "../components/BeachWalks";
import { NearbyTowns } from "../components/NearbyTowns";
import { VisitorTips } from "../components/VisitorTips";
import { LifeguardSeason } from "../components/LifeguardSeason";
import { WikiLink } from "../components/WikiLink";
import { BeachFunFacts, BeachSummary } from "../components/BeachStory";
import { BeachEvents } from "../components/BeachEvents";
import { BeachWeather } from "../components/BeachWeather";
import { BeachPlanner } from "../components/BeachPlanner";
import { BeachWarnings, SurfSafeBadge } from "../components/BeachWarnings";
import { BeachSurfVideos } from "../components/BeachSurfVideos";
import { IceNotice } from "../components/IceNotice";
import { WeatherAmbience } from "../components/WeatherAmbience";
import { BeachDirections } from "../components/BeachDirections";
import { BeachAccess } from "../components/BeachAccess";
import { setSeaWave } from "../lib/seaAmbience";
import { BeachSwimScore } from "../components/SwimScore";
import { TideRange } from "../components/TideRange";
import { LowTideWalks } from "../components/LowTideWalks";
import { TidalWalkCard, walksNear } from "../components/TidalWalks";
import { countryOf, countrySlug, regionOf } from "./CountryBeaches";
import { ShareBeachButton } from "../components/ShareBeachButton";
import { track } from "../lib/track";
import { tidyTitle } from "../components/PhotoInfoCard";

interface BeachData {
  slug: string; name: string; area: string; lat: number; lon: number;
  canonical?: string;
  inland?: boolean;
  naturist?: boolean;
  unnamed?: boolean;
  conditions: { water_temp?: number | null; wave_height?: number | null; wave_period?: number | null; saved_at?: string } | null;
  safety?: { level: "danger" | "warn" | "ok" | "unknown"; text: string; kind?: string } | null;
  photos: (Scene & { km?: number })[];
}

const BEACH_KM = 5;
const FALLBACK = "https://images.unsplash.com/photo-1508624217470-5ef0f947d8be?auto=format&fit=crop&w=2000&q=80";
const dayLabel = (iso: string, i: number) => i === 0 ? "today" : i === 1 ? "tomorrow" : new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric" });

const LICENSES: [RegExp, string][] = [[/^CC0/i, "https://creativecommons.org/publicdomain/zero/1.0/"], [/public domain|^PD/i, "https://creativecommons.org/publicdomain/mark/1.0/"]];
const licenseUrl = (l: string) => {
  const cc = l.match(/^CC[ -](BY(?:-SA|-ND|-NC|-NC-SA|-NC-ND)?)[ -]?(\d\.\d)?/i);
  if (cc) return `https://creativecommons.org/licenses/${cc[1].toLowerCase()}/${cc[2] || "4.0"}/`;
  return LICENSES.find(([r]) => r.test(l))?.[1];
};
const copyrightOf = (p: Scene) => /public domain|^PD|^CC0/i.test(p.license || "") ? `Public domain${p.artist ? `, by ${p.artist}` : ""}`
  : `© ${p.artist || "Wikimedia Commons contributor"}${p.license ? `, ${p.license}` : ""}`;
const imageLd = (p: Scene) => ({ "@type": "ImageObject", contentUrl: mediaUrl(p.url), name: tidyTitle(p.title),
  ...(p.artist ? { creditText: p.artist, creator: { "@type": "Person", name: p.artist } } : {}),
  ...(p.license && licenseUrl(p.license) ? { license: licenseUrl(p.license) } : {}),
  copyrightNotice: copyrightOf(p),
  ...(p.page ? { acquireLicensePage: p.page } : {}) });

function useBeachLd(b: BeachData | null) {
  useEffect(() => {
    if (!b) return;
    const el = document.createElement("script");
    el.type = "application/ld+json";
    el.dataset.beach = "1";
    const site = "https://tide.cool";
    const country = countryOf(b.area), region = regionOf(b.area);
    const crumbs = [["beaches", `${site}/beaches`], [country, `${site}/beaches/${countrySlug(country)}`],
      ...(region ? [[region, `${site}/beaches/${countrySlug(country)}/${countrySlug(region)}`]] : []), [b.name, `${site}/beach/${b.slug}`]];
    el.text = JSON.stringify([
      { "@context": "https://schema.org", "@type": "Beach", name: b.name, address: b.area, url: `${site}/beach/${b.slug}`,
        geo: { "@type": "GeoCoordinates", latitude: b.lat, longitude: b.lon },
        ...(b.photos.length ? { image: b.photos.filter((p) => (p.km ?? 0) <= BEACH_KM).slice(0, 20).map(imageLd) } : {}) },
      { "@context": "https://schema.org", "@type": "BreadcrumbList",
        itemListElement: crumbs.map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })) },
    ]);
    document.head.appendChild(el);
    return () => el.remove();
  }, [b]);
}


function DayTides({ b }: { b: BeachData }) {
  const [dates, setDates] = useState<string[]>([]);
  const [saved, setSaved] = useState<string | undefined>();
  const [day, setDay] = useState(0);
  useEffect(() => { if (!b.inland) tidesFor(b.lat, b.lon, 0).then((t) => { setDates(t?.dates || []); setSaved(t?.saved_at); }); }, [b.lat, b.lon, b.inland]);
  if (b.inland) return (
    <section data-testid="beach-page-inland" className="rounded-3xl border border-[#1E3A57] bg-[#0B1724]/80 p-5 backdrop-blur-xl">
      <p className="font-mono text-xs uppercase tracking-[0.25em] text-[#7DD3FC]">lake or river beach</p>
      <p className="mt-2 text-sm text-[#C9DCEC]">this beach is inland, so there are no sea tides or waves here. water levels can still change after heavy rain, follow local signs</p>
    </section>
  );
  return (
    <section data-testid="beach-page-tides" className="rounded-3xl border border-[#1E3A57] bg-[#0B1724]/80 p-5 backdrop-blur-xl">
      <h2 className="font-display text-lg font-semibold">tide times<SavedLabel at={saved} testId="beach-page-tides-saved" /></h2>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {dates.map((d, i) => (
          <button key={d} data-testid={`beach-page-day-${i}`} onClick={() => setDay(i)}
            className={`rounded-full px-3 py-1 font-mono text-[11px] transition-colors ${i === day ? "bg-[#38BDF8] text-[#070F18]" : "border border-[#1E3A57] text-[#C9DCEC] hover:bg-[#102235]"}`}>{dayLabel(d, i)}</button>
        ))}
      </div>
      <TideCurve lat={b.lat} lon={b.lon} day={day} moon={day === 0} testId="beach-page-curve" className="mt-4 text-[#C9DCEC]" />
      {!dates.length && <p className="mt-3 text-sm text-[#8BA2B9]">tide times are out of reach right now</p>}
      {dates.length > 0 && <TideRange lat={b.lat} lon={b.lon} day={day} onPick={setDay} />}
    </section>
  );
}

function LakeTemp({ b }: { b: BeachData }) {
  const [t, setT] = useState<{ temp: number | null; icy?: boolean } | null>(null);
  useEffect(() => {
    const get = () => api<{ temp: number | null; icy?: boolean }>(`/lake-temp?lat=${b.lat}&lon=${b.lon}`).catch(() => ({ temp: null }));
    get().then((r) => r.temp != null ? r : new Promise<{ temp: number | null }>((ok) => setTimeout(() => get().then(ok), 4000))).then(setT);
  }, [b.lat, b.lon]);
  return <>
    <p data-testid="beach-page-lake-temp" className="rounded-2xl bg-[#070F18]/70 p-3"><Droplets size={14} className="mb-1 text-[#38BDF8]" />{t?.temp != null ? `≈ ${Math.round(t.temp)}°C` : "–"}<span className="block text-[11px] text-[#8BA2B9]">lake temperature, estimated</span></p>
    <p className="rounded-2xl bg-[#070F18]/70 p-3 text-[12px] text-[#C9DCEC]"><Waves size={14} className="mb-1 text-[#38BDF8]" />{t?.icy ? "may be frozen or near freezing" : "no sea swell"}<span className="block text-[11px] text-[#8BA2B9]">from the last 30 days of air temperatures · Open-Meteo, CC BY 4.0</span></p>
  </>;
}

function Conditions({ b }: { b: BeachData }) {
  const c = b.conditions;
  return (
    <section data-testid="beach-page-conditions" className="rounded-3xl border border-[#1E3A57] bg-[#0B1724]/80 p-5 backdrop-blur-xl">
      <h2 className="font-display text-lg font-semibold">swimming<SavedLabel at={b.conditions?.saved_at} testId="beach-page-conditions-saved" /></h2>
      <BestSwimTime lat={b.lat} lon={b.lon} testId="beach-page-best-swim" className="mt-3 !text-xs text-[#C9DCEC]" />
      <BeachSwimScore slug={b.slug} />
      <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
        {b.inland ? <LakeTemp b={b} /> : <>
        <p className="rounded-2xl bg-[#070F18]/70 p-3"><Droplets size={14} className="mb-1 text-[#38BDF8]" />{c?.water_temp != null ? `${c.water_temp.toFixed(1)}°C` : "–"}<span className="block text-[11px] text-[#8BA2B9]">sea temperature</span></p>
        <p className="rounded-2xl bg-[#070F18]/70 p-3"><Waves size={14} className="mb-1 text-[#38BDF8]" />{c?.wave_height != null ? `${c.wave_height.toFixed(1)} m` : "–"}<span className="block text-[11px] text-[#8BA2B9]">wave height{c?.wave_period != null ? ` · ${Math.round(c.wave_period)}s` : ""}</span></p>
        </>}
      </div>
      <p className="mt-3 text-[11px] text-[#577390]">a forecast, not a safety check. always follow local signs and lifeguards</p>
    </section>
  );
}

function Photos({ b }: { b: BeachData }) {
  const [open, setOpen] = useState<number | null>(null);
  if (!b.photos.length) return null;
  const shown = open === null ? [] : b.photos.filter((p, i) => i === open || (p.km ?? 0) <= BEACH_KM);
  const slides = shown.map((p) => ({ url: mediaUrl(p.url), title: tidyTitle(p.title), credit: [p.artist, p.license].filter(Boolean).join(" · ") }));
  return (
    <section data-testid="beach-page-photos">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {b.photos.map((p, i) => (
          <figure key={p.url} data-testid={`beach-page-photo-${i}`} className="overflow-hidden rounded-2xl border border-[#1E3A57]/70 bg-[#0B1724]">
            <button data-testid={`beach-page-photo-open-${i}`} onClick={() => setOpen(i)} aria-label={`Open ${tidyTitle(p.title)} full screen`} className="block w-full cursor-zoom-in overflow-hidden">
              <img src={mediaUrl(p.url)} alt={`${tidyTitle(p.title)} near ${b.name}`} loading="lazy" className="aspect-[4/3] w-full object-cover transition-transform duration-500 hover:scale-105" />
            </button>
            <figcaption className="p-2.5">
              <p className="truncate text-xs text-[#F0F9FF]">{tidyTitle(p.title)}</p>
              <p className="truncate font-mono text-[10px] text-[#577390]">{p.km != null ? `${p.km} km · ` : ""}{p.artist}{p.license ? ` · ${p.license}` : ""}</p>
            </figcaption>
          </figure>
        ))}
      </div>
      {open !== null && <Lightbox slides={slides} start={shown.indexOf(b.photos[open])} onClose={() => setOpen(null)} />}
    </section>
  );
}

function Breadcrumbs({ area }: { area: string }) {
  const country = countryOf(area);
  const region = regionOf(area);
  const link = "hover:text-[#7DD3FC] hover:underline";
  return (
    <nav aria-label="Breadcrumb" data-testid="beach-breadcrumbs" className="flex flex-wrap items-center gap-1.5 font-mono text-xs tracking-[0.15em] text-[#38BDF8]">
      <Link to="/beaches" data-testid="crumb-beaches" className={link}>beaches</Link>
      {area && <><span className="text-[#577390]">›</span><Link to={`/beaches/${countrySlug(country)}`} data-testid="crumb-country" className={link}>{country}</Link></>}
      {region && <><span className="text-[#577390]">›</span><Link to={`/beaches/${countrySlug(country)}/${countrySlug(region)}`} data-testid="crumb-region" className={link}>{region}</Link></>}
    </nav>
  );
}

export default function BeachPage() {
  const { slug = "" } = useParams();
  const { user } = useAuth();
  const [b, setB] = useState<BeachData | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    setB(undefined);
    api<BeachData>(`/beach-pages/${slug}`).then((d) => { if (!live) return; setB(d); if (!d.naturist) rememberBeach(d); }).catch(() => live && setB(null));
    return () => { live = false; };
  }, [slug]);
  useEffect(() => { setSeaWave(b?.conditions?.wave_height ?? null); return () => setSeaWave(null); }, [b]);
  const town = b?.area ? b.area.split(",")[0].trim() : "";
  const near = b?.area ? b.area.split(",").slice(0, 2).join(",") : b?.name || "";
  const wt = b?.conditions?.water_temp != null ? `${b.conditions.water_temp.toFixed(0)}°C` : "";
  const wave = b?.conditions?.wave_height != null ? `${b.conditions.wave_height.toFixed(1)} m` : "";
  const title = !b ? "Beach tide times · Tide"
    : b.inland ? `${b.name}: lake water temperature & weather today${town && !b.name.includes(town) ? ` · ${town}` : ""} · Tide`
    : b.unnamed && town ? `${town} tide times today: high & low tide, beach at ${formatCoords(b.lat, b.lon)} · Tide`
    : `${b.name} tide times today: high & low tide, sea temp${town && !b.name.includes(town) ? ` · ${town}` : ""} · Tide`;
  const desc = !b ? undefined : (b.inland
    ? `${b.name} today${wt ? `: water ${wt}` : ""}. Weather, wind, swim safety, photos and things to do near ${near}.`
    : `High and low tide times for ${b.unnamed && town ? `the beach near ${town}` : b.name} today${wt ? `, sea ${wt}` : ""}${wave ? `, waves ${wave}` : ""}. 7-day tide chart, swim and surf safety, live webcams and photos near ${near}.`).slice(0, 200);
  usePageMeta(title, desc,
    `/beach/${b?.canonical || slug}`);
  useBeachLd(b || null);
  const viewed = useRef("");
  useEffect(() => {
    if (!b || viewed.current === b.slug) return;
    viewed.current = b.slug;
    const key = `tide:viewed:${b.slug}`;
    if (!sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, "1");
      api(`/beach-pages/${b.slug}/view`, { method: "POST" }).catch(() => {});
    }
    track("beach_page_view", { beach_name: b.name, beach_area: b.area, beach_slug: b.slug, country: b.area.split(",").pop()?.trim() || "" });
  }, [b]);
  if (b === undefined) return <TideLoader full label="Finding the beach" />;
  if (b === null) return (
    <div data-testid="beach-page-missing" className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#070F18] text-[#C9DCEC]">
      <p>we couldn't find that beach</p><Link to="/beaches" className="text-[#7DD3FC] hover:underline">see all beaches</Link>
    </div>
  );
  const hero = b.photos[0] ? mediaUrl(b.photos[0].url) : FALLBACK;
  return (
    <div data-testid="beach-page" className="relative min-h-screen bg-[#070F18] text-[#F0F9FF]">
      <div className="absolute inset-x-0 top-0 h-[460px] bg-cover bg-center" style={{ backgroundImage: `url(${hero})` }} />
      <div className="absolute inset-x-0 top-0 h-[460px] bg-gradient-to-b from-[#070F18]/50 via-[#070F18]/60 to-[#070F18]" />
      <WeatherAmbience lat={b.lat} lon={b.lon} className="absolute inset-x-0 top-0 h-[460px]" />
      <div className="relative mx-auto max-w-5xl px-6 pb-16 pt-8">
        <div className="flex items-center justify-between">
          <Link to="/" aria-label="Back to Tide" data-testid="beach-page-home"><Logo /></Link>
          <nav className="flex items-center gap-3 whitespace-nowrap sm:gap-4">
            <Link to={`/map?lat=${b.lat.toFixed(4)}&lon=${b.lon.toFixed(4)}&z=12`} data-testid="beach-page-coast-map" className="flex items-center gap-1.5 font-mono text-xs text-[#C9DCEC] hover:text-white"><ArrowLeft size={13} /> world map</Link>
            <Link to="/beaches" data-testid="beach-page-all" className="flex items-center gap-1.5 font-mono text-[11px] text-[#C9DCEC] hover:text-white sm:text-xs"><ArrowLeft size={13} /> all beaches</Link>
          </nav>
        </div>
        <BeachWarnings slug={b.slug} />
        <div className="relative z-20 mt-12 flex flex-wrap items-end justify-between gap-6 sm:mt-24">
          <div className="tide-rise min-w-0 max-w-full">
            <Breadcrumbs area={b.area} />
            <h1 data-testid="beach-page-name" className="mt-2 font-display text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">{b.name}</h1>
            <BeachSummary slug={b.slug} name={b.name} />
            <BeachNameStory slug={b.slug} />
            <p className="mt-2 flex items-center gap-1.5 text-sm text-[#C9DCEC]"><MapPin size={14} className="text-[#FF6B6B]" />{b.area || formatCoords(b.lat, b.lon)}</p>
            {b.area && <SwimRankBadge area={b.area} />}
            <WikiLink slug={b.slug} />
            {b.safety && <div className="mt-3"><SafetyBadge s={b.safety} testId="beach-page-safety" big /></div>}
            {b.safety?.kind === "ice" && <IceNotice text={b.safety.text} />}
            {b.safety?.level === "danger" && !b.safety.kind && <CalmerNearby slug={b.slug} />}
            {!b.inland && <SurfSafeBadge slug={b.slug} name={b.name} />}
            {!b.inland && <BeachSurfVideos slug={b.slug} name={b.name} />}
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <Link to={`/map?lat=${b.lat.toFixed(4)}&lon=${b.lon.toFixed(4)}&z=12`} data-testid="beach-page-map-link" aria-label={`Show ${b.name} on the coastal map`} title="open the coastal map here"
              className="hidden transition-transform hover:scale-105 sm:block"><PhotoMap lat={b.lat} lon={b.lon} className="w-40 hover:border-[#38BDF8]" testId="beach-page-map" /></Link>
            <BeachDirections name={b.name} lat={b.lat} lon={b.lon} slug={b.slug} />
            <ShareBeachButton name={b.name} area={b.area} slug={b.slug} />
            {!b.naturist && <FavouriteButton b={b} />}
            <BookingLink name={b.name} area={b.area} lat={b.lat} lon={b.lon} slug={b.slug} />
          </div>
        </div>
        <div data-testid="beach-page-water-top">
          <BeachWater slug={b.slug} name={b.name} />
          <BeachSewageReports slug={b.slug} name={b.name} />
        </div>
        <SunsetCountdown slug={b.slug} />
        <NearestCam slug={b.slug} name={b.name} />
        {(nudeMode() || b.naturist) && <section data-testid="beach-page-naturist" className="relative z-20 mt-8 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#FDBA74]/30 bg-[#0B1724]/80 px-5 py-4">
          <p className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.25em] text-[#FDBA74]">naturist mode <BeachRainbow lat={b.lat} lon={b.lon} /></p>
          <NaturistCam lat={b.lat} lon={b.lon} testId="beach-page-naturist-cam" />
          <div className="w-full"><NaturistPeople lat={b.lat} lon={b.lon} name={b.name} town={(b.area || "").split(",")[0]} testId="beach-page-naturist-people" skipUrls={b.photos.map((p) => p.url)} /></div>
          {nudeMode() && <div className="w-full"><NudeVideos testId="beach-page-bonus-videos" /></div>}
        </section>}
        <div className="mt-10 grid gap-5 md:grid-cols-[1.4fr_1fr]">
          <DayTides b={b} />
          <Conditions b={b} />
        </div>
        <Watersports slug={b.slug} />
        <LocalWatersports slug={b.slug} name={b.name} />
        <SwellWeek slug={b.slug} />
        <BeachWeather lat={b.lat} lon={b.lon} name={b.name} />
        <BeachPlanner slug={b.slug} name={b.name} />
        <BeachAccess slug={b.slug} />
        <LifeguardSeason slug={b.slug} />
        <BeachFood slug={b.slug} name={b.name} area={b.area} lat={b.lat} lon={b.lon} />
        <BeachWalks slug={b.slug} name={b.name} lat={b.lat} lon={b.lon} />
        <div className="mt-10"><Photos b={b} /><VisitorPhotoUpload slug={b.slug} name={b.name} /></div>
        {walksNear(b.lat, b.lon).map((w) => <div key={w.id} className="mt-6"><TidalWalkCard w={w} /></div>)}
        <div className="mt-6"><LowTideWalks slug={b.slug} lat={b.lat} lon={b.lon} /></div>
        <SunTimes slug={b.slug} />
        <MoonTides slug={b.slug} lat={b.lat} />
        <BeachWebcams slug={b.slug} name={b.name} />
        <BeachEvents slug={b.slug} name={b.name} auto />
        {nudeMode() ? <NaturistNearby slug={b.slug} lat={b.lat} lon={b.lon} /> : <NearbyBeaches slug={b.slug} />}
        {user && <section className="mt-10 max-w-md rounded-3xl border border-[#1E3A57] bg-[#0B1724]/80 p-5 text-[#C9DCEC]"><BeachWaves lat={b.lat} lon={b.lon} /></section>}
        <AuroraCard slug={b.slug} lat={b.lat} />
        <BeachFunFacts slug={b.slug} name={b.name} />
        <NearbyTowns slug={b.slug} name={b.name} />
        <VisitorTips slug={b.slug} name={b.name} />
        <BeachHistory slug={b.slug} name={b.name} />
        <BeachNature slug={b.slug} name={b.name} />
        {!b.inland && <WildlifeSeason slug={b.slug} />}
        <BeachWrecks slug={b.slug} lat={b.lat} lon={b.lon} />
        <BeachNews slug={b.slug} name={b.name} />
        <BeachSocial slug={b.slug} />
        {!nudeMode() && <BeautyNominate slug={b.slug} name={b.name} />}
        <p className="mt-14 font-mono text-[10px] text-[#577390]">tides, weather and sea data: Open-Meteo · beach data © OpenStreetMap contributors</p>
      </div>
    </div>
  );
}
