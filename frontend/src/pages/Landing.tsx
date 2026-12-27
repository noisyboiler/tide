import { HomeLocalWatersports } from "../components/LocalWatersports";
import { WatersportsLeague } from "../components/WatersportsLeague";
import { SupportersWall } from "../components/Donate";
import { HomeSewage, SewageHotspots, SewageNews } from "../components/SewageReports";
import { RecentBeaches } from "../components/RecentBeaches";
import { GoldenHourCams } from "../components/GoldenHourCams";
import { useEffect, useState } from "react";
import { BeachSearch } from "../components/BeachSearch";
import { CalmerNearby } from "../components/CalmerNearby";
import { SafetyBadge } from "../components/SafetyBadge";
import { Link, useNavigate } from "react-router-dom";
import { Map, Search, Shuffle, TreePalm, Video } from "lucide-react";
import { Logo } from "../components/Logo";
import { useAuth } from "../lib/auth";
import { Dismissible } from "../components/Dismissible";
import { BeachOfTheDay } from "../components/BeachOfTheDay";
import { CalmestNearMe } from "../components/CalmestNearMe";
import { FocusPlace, useFocusPlace } from "../lib/focusPlace";
import { setSeaWave } from "../lib/seaAmbience";
import { SeaSoundsToggle } from "../components/SeaSounds";
import { InstallApp } from "../components/InstallApp";
import { CamOfTheDay } from "../components/CamOfTheDay";
import { EventsNearMe } from "../components/EventsNearMe";
import { WeatherNow } from "../components/WeatherNow";
import { NearestBeaches } from "../components/NearestBeaches";
import { NewsBox } from "../components/SharkNews";
import { SurfVideos } from "../components/SurfVideos";
import { FactOfTheDay } from "../components/FactOfTheDay";
import { FunFactsGrid } from "../components/FunFactsGrid";
import { PhotoOfTheDay } from "../components/PhotoOfTheDay";
import { WalkOfTheDay } from "../components/WalkOfTheDay";
import { WarmestBeach } from "../components/WarmestBeach";
import { LongestBeach } from "../components/LongestBeach";
import { SmallestBeaches } from "../components/SmallestBeaches";
import { DangerousBeach } from "../components/DangerousBeach";
import { BeautifulBeaches } from "../components/BeautifulBeaches";
import { StoryOfTheDay } from "../components/StoryOfTheDay";
import { WreckOfTheDay } from "../components/WreckOfTheDay";
import { LovedLakeBeaches } from "../components/LovedLakeBeaches";
import { WaterLeague } from "../components/WaterLeague";
import { CoastlineLeague } from "../components/CoastlineLeague";
import { CleanWaterLeague } from "../components/CleanWaterLeague";
import { WarmestLeague } from "../components/WarmestLeague";
import { PartyBeaches } from "../components/PartyBeaches";
import { LakeLeague } from "../components/LakeLeague";
import { BigSwells } from "../components/BigSwells";
import { IceSwimClub } from "../components/IceSwimClub";
import { SnorkelPicks } from "../components/SnorkelPicks";
import { SurfClassics } from "../components/SurfClassics";
import { SecretBeaches } from "../components/SecretBeaches";
import { BeachLeague, SwimLeague, VisitLeague } from "../components/BeachLeague";
import { WeatherAmbience } from "../components/WeatherAmbience";
import { useHomeSpot } from "../components/WeatherNow";
import { api, mediaUrl } from "../lib/api";
import { nearestPhoto } from "../lib/geo";
import { Bg, loadBackgrounds, NextViewButton, RotatingBackground, useBackgrounds } from "../components/RotatingBackground";
import { usePageMeta } from "../lib/seo";

const SLIDE_MS = 8000;

function useBeachSlides(focus: FocusPlace | null) {
  const [slides, setSlides] = useState<Bg[]>([]);
  const [i, setI] = useState(0);
  useEffect(() => {
    setSlides([]);
    setI(0);
    if (!focus?.slug) return;
    let alive = true;
    const load = (retry: boolean) => api<{ conditions?: { wave_height?: number | null } | null; photos: { url: string; title: string; artist?: string; license?: string; page?: string; km?: number; lat?: number; lon?: number }[] }>(`/beach-pages/${focus.slug}`)
      .then((b) => {
        if (!alive) return;
        setSeaWave(b.conditions?.wave_height ?? null);
        const own = b.photos.filter((p) => (p.km ?? 0) <= 5).map((p) => ({ url: mediaUrl(p.url), title: p.title, artist: p.artist || "", license: p.license || "", page: p.page || "", lat: p.lat ?? focus.lat, lon: p.lon ?? focus.lon }));
        if (own.length) setSlides(own);
        else if (retry) setTimeout(() => load(false), 8000);
      }).catch(() => {});
    load(true);
    return () => { alive = false; setSeaWave(null); };
  }, [focus?.slug]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (slides.length < 2) return;
    const t = setTimeout(() => setI((n) => (n + 1) % slides.length), SLIDE_MS);
    return () => clearTimeout(t);
  }, [slides, i]);
  return { bg: slides[i] || null, next: () => setI((n) => (slides.length ? (n + 1) % slides.length : 0)) };
}

const SOURCES: [string, string, string][] = [
  ["tides, weather, sea and lake temperatures (CC BY 4.0)", "Open-Meteo", "https://open-meteo.com/"],
  ["beaches, map, facilities, walks, wrecks, pubs and cafés (ODbL)", "© OpenStreetMap contributors", "https://www.openstreetmap.org/copyright"],
  ["beach list and places", "Wikidata", "https://www.wikidata.org/"],
  ["photos, each credited to its author and licence", "Wikimedia Commons", "https://commons.wikimedia.org/"],
  ["stories, wrecks and fun facts (CC BY-SA 4.0)", "Wikipedia", "https://www.wikipedia.org/"],
  ["live webcams", "Windy.com", "https://www.windy.com/webcams"],
  ["rain radar", "RainViewer", "https://www.rainviewer.com/"],
  ["aurora forecast", "NOAA Space Weather Prediction Center", "https://www.swpc.noaa.gov/"],
  ["walking routes", "Waymarked Trails", "https://hiking.waymarkedtrails.org/"],
  ["travel times", "FOSSGIS OSRM routing", "https://routing.openstreetmap.de/"],
  ["place names", "Nominatim, GeoNames and BigDataCloud", "https://nominatim.org/"],
  ["bathing water ratings, Europe (CC BY 4.0)", "European Environment Agency", "https://www.eea.europa.eu/en/topics/in-depth/bathing-water"],
  ["bathing water ratings, England (OGL)", "Environment Agency", "https://www.gov.uk/government/publications/bathing-waters-in-england-compliance-reports"],
  ["bathing water ratings, Wales (OGL)", "Natural Resources Wales", "https://www.gov.wales/bathing-water-classifications"],
  ["bathing water ratings, Scotland and Northern Ireland (OGL)", "SEPA and DAERA", "https://www.sepa.org.uk/environment/water/bathing-waters/"],
  ["bathing water ratings, Ireland (CC BY 4.0)", "EPA Ireland, beaches.ie", "https://www.beaches.ie/"],
  ["live sewage overflows, England (CC BY 4.0)", "water companies via Stream", "https://www.streamwaterdata.co.uk/"],
  ["live sewage overflows, Wales and Scotland (OGL)", "Welsh Water and Scottish Water", "https://www.scottishwater.co.uk/"],
  ["pollution and beach headlines, © each publisher", "Google News", "https://news.google.com/"],
  ["wildlife and plant sightings, photos © each observer", "iNaturalist", "https://www.inaturalist.org/"],
  ["coastline lengths (public domain)", "CIA World Factbook", "https://www.cia.gov/the-world-factbook/"],
];

function BeachCount() {
  const [c, setC] = useState<{ beaches: number; countries: number; territories?: number } | null>(null);
  useEffect(() => { api<{ beaches: number; countries: number; territories?: number }>("/beach-count").then(setC).catch(() => {}); }, []);
  if (!c) return null;
  return <p data-testid="landing-beach-count" className="mt-2 font-mono text-[11px] text-[#C9DCEC]/80"><span className="font-semibold text-[#F0F9FF]">{c.beaches.toLocaleString()}</span> beaches and lakes mapped in {c.countries} countries{c.territories ? ` and ${c.territories} territories` : ""}</p>;
}

function DataSources() {
  return (
    <div data-testid="landing-data-sources" className="max-w-2xl font-mono text-[10px] leading-relaxed text-[#8BA2B9] opacity-40 transition-opacity duration-300 hover:opacity-100 focus-within:opacity-100">
      <p className="uppercase tracking-[0.2em] text-[#577390]">data sources</p>
      <p className="mt-1">
        {SOURCES.map(([what, who, url], i) => (
          <span key={who}>{i ? " · " : ""}{what}: <a href={url} target="_blank" rel="noreferrer" data-testid={`data-source-${i}`} className="underline-offset-2 hover:text-[#F0F9FF] hover:underline">{who}</a></span>
        ))}
      </p>
      <p className="mt-1">events, markets, news and fun-fact picks are found with AI from public web pages and Wikipedia, with links to each source. forecasts are estimates, not safety advice</p>
    </div>
  );
}

export default function Landing() {
  const navigate = useNavigate();
  usePageMeta("Tide · tide times, sea temperature and live beach cams", "Free tide times, sea temperature, waves and safe swims for 47,000+ beaches worldwide, plus live beach cams, coastal walks, photos and things to do nearby.", "/");
  const { user } = useAuth();
  const focus = useFocusPlace();
  const { current, next, goTo, total } = useBackgrounds(!!focus);
  const { bg: beachBg, next: nextSlide } = useBeachSlides(focus);
  const spot = useHomeSpot(focus);
  useEffect(() => {
    if (!focus) return;
    const prev = document.title;
    document.title = `${focus.name} tide times · tide`;
    return () => { document.title = prev; };
  }, [focus?.name]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!focus) return;
    loadBackgrounds().then((list) => {
      const near = nearestPhoto(list, focus.lat, focus.lon);
      if (near) goTo(near.url);
    });
  }, [focus, goTo]);
  return (
    <div className="relative min-h-screen overflow-hidden bg-[#070F18] text-[#F0F9FF]" data-testid="landing-page">
      <RotatingBackground bg={beachBg || current} />
      <div className="absolute inset-0 bg-gradient-to-r from-[#070F18] via-[#070F18]/85 to-[#070F18]/30" />
      <div className="grain absolute inset-0" />
      {spot && <WeatherAmbience lat={spot.lat} lon={spot.lon} />}
      <div className="relative z-10 mx-auto flex min-h-screen max-w-6xl flex-col px-6 pb-28 pt-8 sm:px-10 sm:pb-12">
        <h1 data-testid="tide-title" className="w-fit"><Logo /></h1>
        <BeachSearch small className="mt-3" />
        <BeachCount />
        <div className="flex flex-1 flex-col pb-16 pt-8">
          <p data-testid="landing-eyebrow" className="tide-rise mb-5 font-mono text-base tracking-[0.3em] text-[#38BDF8] sm:text-lg">tides and beaches</p>
          <h2 className="tide-rise max-w-3xl font-display text-5xl font-bold leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl" style={{ animationDelay: "80ms" }}>
            <span data-testid="landing-headline" key={focus?.name || "default"} className="tide-rise inline-block">{focus ? focus.name : user ? "the sea is calling" : "the sea is calling"}</span>
            {!user && (<><br /><span className="text-[#FF6B6B]" data-testid="join-the-tide">follow the tide</span></>)}
          </h2>
          {focus?.safety && focus.safety.level !== "ok" && <div className="mt-4"><SafetyBadge s={focus.safety} testId="landing-safety" big /></div>}
          {focus?.safety?.level === "danger" && !(focus.safety as { kind?: string }).kind && focus.slug && <CalmerNearby slug={focus.slug} />}
          <div className="tide-rise mt-10 flex flex-col items-start gap-3" style={{ animationDelay: "240ms" }}>
            <div data-testid="explore-buttons" className="grid w-full max-w-2xl grid-cols-2 gap-2 sm:grid-cols-4">
              <Link to="/beaches" data-testid="landing-browse-beaches-btn" className="tide-btn flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#F0F9FF] px-2 py-2 text-[11px] font-semibold text-[#070F18] shadow-[0_0_40px_rgba(56,189,248,0.25)] hover:bg-white">
                <TreePalm size={13} className="text-[#0EA5E9]" /> explore beaches
              </Link>
              <Link to="/cams" data-testid="landing-explore-cams-btn" className="tide-btn flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-[#7DD3FC]/40 bg-[#070F18]/50 px-2 py-2 text-[11px] font-semibold text-[#E0F2FE] backdrop-blur-md hover:bg-[#070F18]/80">
                <Video size={13} className="text-[#7DD3FC]" /> beach cams
              </Link>
              <Link to="/map" data-testid="landing-coast-map-btn" className="tide-btn flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-[#7DD3FC]/40 bg-[#070F18]/50 px-2 py-2 text-[11px] font-semibold text-[#E0F2FE] backdrop-blur-md hover:bg-[#070F18]/80">
                <Map size={13} className="text-[#7DD3FC]" /> world map
              </Link>
              <CalmestNearMe />
            </div>
            <button data-testid="landing-random-beach-btn" onClick={() => api<{ slug: string }>("/random-beach").then((r) => navigate(`/beach/${r.slug}`)).catch(() => {})}
              className="group flex items-center gap-1.5 font-mono text-[11px] text-[#7DD3FC] hover:text-white">
              <Shuffle size={13} className="transition-transform group-hover:rotate-180" /> go to a random beach
            </button>
            <Link to="/species" data-testid="landing-species-link" className="flex items-center gap-1.5 font-mono text-[11px] text-[#86EFAC] hover:text-white">
              <Search size={13} /> find beaches by animal or plant
            </Link>
          </div>
          <div data-testid="home-column" className="flex w-full max-w-2xl flex-col [&>*]:w-full [&>*]:max-w-none">
          {!focus && <div className="mt-8" data-testid="home-sewage-top"><SewageNews /><HomeSewage className="mt-3" /><SewageHotspots className="mt-3" /><WaterLeague className="mt-3" /></div>}
          {!focus && <RecentBeaches className="mt-8" />}
          <BeachOfTheDay className="mt-10" picked={focus} />
          <WeatherNow focus={focus} className="mt-3" />
          {!focus && <NearestBeaches className="mt-4" />}
          {!focus && <CamOfTheDay className="mt-3" />}
          {!focus && <GoldenHourCams className="mt-3" />}
          {!focus && <PhotoOfTheDay className="mt-3" />}
          {!focus && <FactOfTheDay className="mt-3" />}
          {!focus && <WalkOfTheDay className="mt-3" />}
          {!focus && <WarmestBeach className="mt-3" />}
          {!focus && <WarmestBeach cold className="mt-3" />}
          {!focus && <IceSwimClub className="mt-3" />}
          {!focus && <SnorkelPicks className="mt-3" />}
          {!focus && <SurfClassics className="mt-3" />}
          {!focus && <SecretBeaches className="mt-3" />}
          {!focus && <EventsNearMe className="mt-3" />}
          {!focus && <NewsBox topic="surf" className="mt-10" />}
          {!focus && <NewsBox topic="shark" className="mt-3" />}
          {!focus && <BeachLeague className="mt-3" />}
          {!focus && <SwimLeague className="mt-3" />}
          {!focus && <VisitLeague className="mt-3" />}
          {!focus && <CleanWaterLeague className="mt-3" />}
          {!focus && <WarmestLeague className="mt-3" />}
          {!focus && <CoastlineLeague className="mt-3" />}
          {!focus && <FunFactsGrid className="mt-3" />}
          {!focus && <LongestBeach className="mt-3" />}
          {!focus && <StoryOfTheDay className="mt-3" />}
          {!focus && <WreckOfTheDay className="mt-3" />}
          {!focus && <BeautifulBeaches className="mt-3" />}
          {!focus && <LovedLakeBeaches className="mt-3" />}
          {!focus && <LakeLeague className="mt-3" />}
          {!focus && <PartyBeaches className="mt-3" />}
          {!focus && <SupportersWall className="mt-3" />}
          {!focus && <HomeLocalWatersports className="mt-3" />}
          {!focus && <WatersportsLeague className="mt-3" />}
          {!focus && <BigSwells className="mt-3" />}
          {!focus && <DangerousBeach className="mt-3" />}
          {!focus && <SmallestBeaches className="mt-3" />}
          {!focus && <SurfVideos className="mt-3" />}
          </div>
        </div>
        <LandingFooter />
      </div>
      <NextViewButton onNext={beachBg ? nextSlide : next} bg={beachBg || current} total={total} />
    </div>
  );
}

function LandingFooter() {
  return (
    <>
    <footer className="mt-4 flex flex-col items-start gap-5" data-testid="landing-footer">
      <div className="flex flex-wrap gap-2"><SeaSoundsToggle pill /><InstallApp pill /></div>
      <nav className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[10px] text-[#8BA2B9] opacity-40 transition-opacity duration-300 hover:opacity-100 focus-within:opacity-100" data-testid="landing-footer-links">
        <Link to="/map" data-testid="landing-map-link" className="hover:text-[#F0F9FF]">world map</Link>
        <Link to="/beaches" data-testid="landing-beaches-link" className="hover:text-[#F0F9FF]">beaches</Link>
        <Link to="/privacy" data-testid="landing-privacy-link" className="hover:text-[#F0F9FF]">privacy</Link>
        <Link to="/data-deletion" data-testid="landing-data-deletion-link" className="hover:text-[#F0F9FF]">data deletion</Link>
        <Link to="/sitemap" data-testid="landing-sitemap-link" className="hover:text-[#F0F9FF]">beach list</Link>
        <Link to="/surf-schools" data-testid="landing-surf-schools-link" className="hover:text-[#F0F9FF]">surf schools</Link>
        <Link to="/tides" data-testid="landing-town-tides-link" className="hover:text-[#F0F9FF]">tide times by town</Link>
        <a href="mailto:noisyboiler@googlemail.com" data-testid="landing-contact-link" className="hover:text-[#F0F9FF]">contact: noisyboiler@googlemail.com</a>
      </nav>
      <DataSources />
    </footer>
    </>
  );
}
