import PaymentResult from "./pages/PaymentResult";
import { DonateButton } from "./components/Donate";
import { PageContents } from "./components/PageContents";
import { Breadcrumbs, ScrollToTop } from "./components/Breadcrumbs";
import ReviewPhoto from "./pages/ReviewPhoto";
import { FeedLimits } from "./components/FeedLimits";
import LakePage from "./pages/LakePage";
import SurfSchools from "./pages/SurfSchools";
import OwnerPage from "./pages/OwnerPage";
import TownTides, { TownsIndex } from "./pages/TownTides";
import { SurfBanner } from "./components/SurfBanner";
import { TrustpilotFooter, ReviewPrompt } from "./components/TrustpilotFooter";
import { HeaderShare, MobileShare } from "./components/HeaderShare";
import { useEffect, useState } from "react";
import SpeciesSearch from "./pages/SpeciesSearch";
import StoryArchive from "./pages/StoryArchive";
import { SecretWords } from "./lib/secret";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { SeaSoundsPlayer } from "./components/SeaSounds";
import { Toaster } from "sonner";
import { AuthProvider, useAuth } from "./lib/auth";
import { TideLoader } from "./components/TideLoader";
import Landing from "./pages/Landing";
import Onboarding from "./pages/Onboarding";
import Layout from "./components/Layout";
import { ImageCredits } from "./components/ImageCredits";
import { RandomBeachButton } from "./components/RandomBeachButton";
import Feed from "./pages/Feed";
import Thread from "./pages/Thread";
import ProfilePage from "./pages/Profile";
import SearchPage from "./pages/Search";
import NotificationsPage from "./pages/Notifications";
import CollectedPage from "./pages/Collected";
import TreasurePage from "./pages/Treasure";
import ExploreMap from "./pages/ExploreMap";
import BeachPage from "./pages/BeachPage";
import BeachesIndex from "./pages/BeachesIndex";
import CountryBeaches from "./pages/CountryBeaches";
import SiteMap from "./pages/SiteMap";
import { BeachSearch } from "./components/BeachSearch";
import TidalWalksPage from "./pages/TidalWalksPage";
import CollectionPage from "./pages/CollectionPage";
import SunsetCams from "./pages/SunsetCams";
import ExploreCams from "./pages/ExploreCams";
import NaturistBeaches from "./pages/NaturistBeaches";
import SecretBeachesMap from "./pages/SecretBeachesMap";
import { DataDeletionPage, PrivacyPage } from "./pages/Legal";

function Gate() {
  const location = useLocation();
  const { user } = useAuth();
  if (location.pathname === "/privacy") return <PrivacyPage />;
  if (location.pathname === "/data-deletion") return <DataDeletionPage />;
  if (location.pathname === "/map") return <ExploreMap />;
  if (location.pathname === "/beaches") return <BeachesIndex />;
  if (location.pathname === "/sitemap") return <SiteMap />;
  if (location.pathname === "/payment/success") return <PaymentResult />;
  if (location.pathname === "/payment/cancel") return <PaymentResult cancelled />;
  if (location.pathname === "/tidal-walks") return <TidalWalksPage />;
  if (location.pathname === "/cams") return <ExploreCams />;
  if (location.pathname === "/naturist") return <NaturistBeaches />;
  if (location.pathname === "/secret-beaches") return <SecretBeachesMap />;
  if (location.pathname === "/stories") return <StoryArchive />;
  if (location.pathname === "/species") return <SpeciesSearch />;
  if (location.pathname === "/sunset-cams") return <SunsetCams key="sunset" phase="sunset" />;
  if (location.pathname === "/surf-schools") return <SurfSchools />;
  if (location.pathname === "/owner") return <OwnerPage />;
  if (location.pathname === "/tides") return <TownsIndex />;
  if (location.pathname.startsWith("/tides/")) return <Routes><Route path="/tides/:town" element={<TownTides />} /></Routes>;
  if (location.pathname === "/sunrise-cams") return <SunsetCams key="sunrise" phase="sunrise" />;
  if (location.pathname.startsWith("/collections/")) return <Routes><Route path="/collections/:key" element={<CollectionPage />} /></Routes>;
  if (location.pathname.startsWith("/beaches/")) return <Routes><Route path="/beaches/:country" element={<CountryBeaches />} /><Route path="/beaches/:country/:region" element={<CountryBeaches />} /></Routes>;
  if (location.pathname.startsWith("/review-photo/")) return <Routes><Route path="/review-photo/:id" element={<ReviewPhoto />} /></Routes>;
  if (location.pathname.startsWith("/lakes/")) return <Routes><Route path="/lakes/:slug" element={<LakePage />} /></Routes>;
  if (location.pathname.startsWith("/beach/")) return <Routes><Route path="/beach/:slug" element={<BeachPage />} /></Routes>;
  if (user === undefined) return <TideLoader full label="Checking the tides" />;
  if (user === null) return <Landing />;
  if (!user.handle) return <Onboarding />;
  return (
    <Layout>
      <Routes>
        <Route path="/home" element={<Feed />} />
        <Route path="/wave/:id" element={<Thread />} />
        <Route path="/u/:handle" element={<ProfilePage />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/treasure" element={<TreasurePage />} />
        <Route path="/shells" element={<CollectedPage kind="shells" />} />
        <Route path="/ripples" element={<CollectedPage kind="ripples" />} />
        <Route path="*" element={<Navigate to="/home" replace />} />
      </Routes>
    </Layout>
  );
}

const SEARCH_PAGES = ["/beach", "/surf-schools", "/tides", "/tidal-walks", "/collections", "/sunset-cams", "/sunrise-cams", "/sitemap", "/privacy", "/data-deletion"];

function useHideOnScroll() {
  const [hide, setHide] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const on = () => { const y = window.scrollY; if (Math.abs(y - last) > 8) { setHide(y > last && y > 120); last = y; } };
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return hide;
}

function FloatingSearch() {
  const { pathname } = useLocation();
  const hide = useHideOnScroll();
  if (!SEARCH_PAGES.some((p) => pathname.startsWith(p))) return null;
  return (
    <div data-testid="floating-search"
      className={`sticky top-0 z-40 flex justify-center bg-[#070F18]/80 px-3 pb-2 pt-6 backdrop-blur-md transition-transform duration-300 ${hide ? "max-md:-translate-y-full" : ""} md:fixed md:left-1/2 md:top-3 md:-translate-x-1/2 md:bg-transparent md:p-0 md:backdrop-blur-none`}>
      <div className="flex w-full max-w-md items-center gap-2 md:w-auto md:max-w-none">
        <BeachSearch go className="w-full max-w-md md:w-[min(30rem,40vw)]" />
        <MobileShare />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <span data-testid="for-juliette" className="pointer-events-none absolute right-3 top-1 z-[2147483647] sm:fixed select-none font-mono text-[10px] lowercase tracking-wider text-[#E0F2FE]/90 [text-shadow:0_0_6px_rgba(7,15,24,0.95),0_1px_2px_rgba(7,15,24,0.9)]">
          for juliette
        </span>
        <ScrollToTop />
        <TrustpilotFooter />
        <FloatingSearch />
        <HeaderShare searchPages={SEARCH_PAGES} />
        <Breadcrumbs />
        <PageContents />
        <SecretWords />
        <ImageCredits />
        <RandomBeachButton />
        <DonateButton />
        <Gate />
        <SurfBanner />
        <ReviewPrompt />
        <FeedLimits />
        <SeaSoundsPlayer />
        <Toaster
          theme="dark"
          position="bottom-center"
          toastOptions={{ style: { background: "#0B1724", border: "1px solid #0EA5E9", color: "#F0F9FF" } }}
        />
      </AuthProvider>
    </BrowserRouter>
  );
}
