import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Heart, Moon, Volume2, VolumeX } from "lucide-react";
import { startSea, stopSea } from "../lib/seaSounds";
import { toast } from "sonner";
import { api, errMsg, Me, mediaUrl } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Bg, loadBackgrounds } from "./RotatingBackground";
import { PhotoInfoCard, tidyTitle } from "./PhotoInfoCard";
import { CalmClock } from "./CalmClock";
import { TideCurve } from "./TideCurve";
import { LocationPrompt } from "./LocationPrompt";
import { NearestBeachButton } from "./NearestBeachButton";
import { TideSearch } from "./TideSearch";
import { FocusMap } from "./FocusMap";
import { BeachSearch } from "./BeachSearch";
import { useFocusPlace } from "../lib/focusPlace";
import { nearestPhoto } from "../lib/geo";
import { Dismissible } from "./Dismissible";
import { FavouritesStrip, SceneGreeting, ShareSceneButton } from "./SceneExtras";

const SOTD_KEY = "tide:sotd";
const today = () => new Date().toLocaleDateString("en-CA");
const preload = (src: string) => new Promise<void>((ok, fail) => {
  const img = new Image();
  img.onload = () => ok();
  img.onerror = () => fail(new Error("That photo didn't load, try again"));
  img.src = src;
});
const nextFavourite = (favs: string[], current: string) => favs[(favs.indexOf(current) + 1) % favs.length];
const pill = "tide-btn flex items-center gap-2 rounded-full border border-[#7DD3FC]/30 bg-[#070F18]/55 px-3.5 py-2 text-xs font-semibold text-[#E0F2FE] backdrop-blur-md transition-colors hover:bg-[#070F18]/80 disabled:opacity-60";

interface Controls { current: string; bg: Bg | null; busy: boolean; setCover: (url: string) => void; onCalm: () => void; sound: boolean; toggleSound: () => void }

function SceneControls({ current, bg, busy, setCover, onCalm, sound, toggleSound }: Controls) {
  const { user, setUser } = useAuth();
  const favs = user?.fav_scenes || [];
  const isFav = favs.includes(current);
  const cycleFavs = favs.filter((u) => u !== current).length > 0;

  const swap = async () => {
    if (cycleFavs) return setCover(nextFavourite(favs, current));
    const list = (await loadBackgrounds()).filter((b) => b.url !== current);
    if (list.length) setCover(list[Math.floor(Math.random() * list.length)].url);
  };
  const toggleFav = async () => {
    if (!user) return;
    try {
      const r = await api<{ fav_scenes: string[] }>(isFav ? "/me/fav-scenes/remove" : "/me/fav-scenes", { method: "POST", json: { url: current } });
      setUser({ ...user, fav_scenes: r.fav_scenes });
      toast.success(isFav ? "Removed from favourite scenes" : "Saved to favourite scenes");
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  return (
    <div className="calm-hide absolute bottom-14 left-6 z-10 hidden flex-col items-start gap-2 sm:flex">
      <Dismissible id="favourites" label="favourite scenes"><FavouritesStrip favs={favs} current={current} onPick={setCover} /></Dismissible>
      <Dismissible id="location" label="your location"><LocationPrompt /></Dismissible>
      <div className="flex items-end gap-3">
        <FocusMap row tideClassName="w-44">
        {bg && (
          <Dismissible id="scene-map" label="the map and tides" className="flex items-end gap-2">
            <PhotoInfoCard key={bg.url} bg={bg} align="start" />
            <TideCurve lat={bg.lat} lon={bg.lon} testId="scene-tides" moon className="w-40 rounded-lg bg-[#070F18]/55 px-2 py-1.5 text-[#C9DCEC] backdrop-blur-md" />
          </Dismissible>
        )}
        </FocusMap>
        <TideSearch align="start" />
        <NearestBeachButton align="start" />
        <button data-testid="change-scene-btn" onClick={swap} disabled={busy} aria-label={cycleFavs ? "Next favourite scene" : "Change scene"} title={cycleFavs ? `next favourite (${favs.length})` : "next view"}
          className="tide-btn cursor-tide-logo flex h-12 w-12 items-center justify-center rounded-full bg-[#38BDF8] text-[#070F18] shadow-[0_0_24px_rgba(56,189,248,0.35)] hover:bg-[#7DD3FC] disabled:opacity-60">
          <span className={`nudge-right flex ${busy ? "animate-pulse" : ""}`}><ArrowRight size={22} strokeWidth={2.5} /></span>
        </button>
        {current && (
          <button data-testid="fav-scene-btn" data-active={isFav} onClick={toggleFav} aria-label={isFav ? "Remove from favourite scenes" : "Save to favourite scenes"}
            title={isFav ? "remove from favourites" : "save to favourites"} className={`${pill} h-12 w-12 justify-center px-0`}>
            <Heart size={14} className={`transition-transform active:scale-125 ${isFav ? "fill-[#FF6B6B] text-[#FF6B6B]" : "text-[#7DD3FC]"}`} />
          </button>
        )}
        {bg && <ShareSceneButton scene={bg} pill={pill} />}
        <button data-testid="calm-mode-btn" onClick={onCalm} aria-label="Calm mode: show only the scenery" title="calm mode · move the mouse to come back"
          className={`${pill} h-12 w-12 justify-center px-0`}><Moon size={14} className="text-[#7DD3FC]" /></button>
        <button data-testid="sea-sounds-btn" data-on={sound} onClick={toggleSound} aria-label={sound ? "Turn sea sounds off" : "Turn sea sounds on"} title={sound ? "sea sounds on in calm mode" : "sea sounds off"}
          className={`${pill} h-12 w-12 justify-center px-0`}>{sound ? <Volume2 size={14} className="text-[#7DD3FC]" /> : <VolumeX size={14} className="text-[#577390]" />}</button>
      </div>
    </div>
  );
}

function useSceneOfTheDay(banner: string, enabled: boolean) {
  const [sotd, setSotd] = useState<Bg | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const day = today();
    const saved = JSON.parse(localStorage.getItem(SOTD_KEY) || "{}");
    if (saved.day === day && saved.dismissed) return;
    api<Bg>(`/me/scene-of-the-day?day=${day}`)
      .then((s) => {
        localStorage.setItem(SOTD_KEY, JSON.stringify({ day, dismissed: false }));
        if (s.url !== banner) setSotd(s);
      })
      .catch(() => {});
  }, [enabled]); // eslint-disable-line react-hooks/exhaustive-deps
  const dismiss = useCallback(() => {
    localStorage.setItem(SOTD_KEY, JSON.stringify({ day: today(), dismissed: true }));
    setSotd(null);
  }, []);
  return { sotd, dismiss };
}

const SOUND_KEY = "tide:sea-sounds";

function useCalmExtras(calm: boolean, pool: string[], start: string) {
  const [slide, setSlide] = useState<string | null>(null);
  const [sound, setSound] = useState(() => localStorage.getItem(SOUND_KEY) !== "0");
  useEffect(() => {
    if (!calm) return setSlide(null);
    let at = start;
    const t = setInterval(() => {
      const options = pool.filter((u) => u !== at);
      if (!options.length) return;
      const next = pool.length > 1 && pool.includes(at) ? pool[(pool.indexOf(at) + 1) % pool.length] : options[Math.floor(Math.random() * options.length)];
      preload(mediaUrl(next)).then(() => { at = next; setSlide(next); }).catch(() => {});
    }, 30000);
    return () => clearInterval(t);
  }, [calm]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (calm && sound) startSea();
    else stopSea();
  }, [calm, sound]);
  useEffect(() => stopSea, []);
  const toggleSound = () => setSound((v) => {
    localStorage.setItem(SOUND_KEY, v ? "0" : "1");
    return !v;
  });
  return { slide, sound, toggleSound };
}

export function SceneryBackdrop({ calm, onCalm }: { calm: boolean; onCalm: () => void }) {
  const { user, setUser } = useAuth();
  const [list, setList] = useState<Bg[]>([]);
  const [fallback, setFallback] = useState<Bg | null>(null);
  const [loadedUrl, setLoadedUrl] = useState("");
  const [under, setUnder] = useState("");
  const [busy, setBusy] = useState(false);
  const own = user?.banner || "";
  const focus = useFocusPlace();
  const { sotd, dismiss } = useSceneOfTheDay(own, !!user);

  useEffect(() => {
    loadBackgrounds().then(setList);
  }, []);
  useEffect(() => {
    if (own) return;
    api<Bg>("/cover-of-the-week").then(setFallback).catch(() => {});
  }, [own]);

  const setCover = async (url: string) => {
    setBusy(true);
    try {
      await preload(mediaUrl(url));
      setUser(await api<Me>("/me", { method: "PATCH", json: { coastal_banner: url } }));
      dismiss();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const ownScene: Bg | null = own
    ? list.find((b) => b.url === own) || { url: own, title: "", artist: user?.banner_credit?.artist || "", license: user?.banner_credit?.license || "", page: user?.banner_credit?.page || "" }
    : fallback;
  const focusBg = focus ? nearestPhoto(list, focus.lat, focus.lon) : null;
  const base = focusBg || sotd || ownScene;
  const favs = user?.fav_scenes || [];
  const { slide, sound, toggleSound } = useCalmExtras(calm, favs.length ? favs : list.map((b) => b.url), base?.url || "");
  const scene = slide ? list.find((b) => b.url === slide) || { ...(base as Bg), url: slide, title: "" } : base;
  if (!scene) return <div className="fixed inset-0 bg-[#070F18]" />;
  const src = mediaUrl(scene.url);
  const catalogued = !!sotd || list.some((b) => b.url === scene.url);
  return (
    <div className="fixed inset-0" data-testid="scenery-backdrop">
      <div className="absolute inset-0 bg-[#070F18]" />
      {under && under !== src && <img src={under} alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" />}
      <img src={src} alt={scene.title || "Your coastal cover"} key={src} onLoad={() => { setLoadedUrl(src); setTimeout(() => setUnder(src), 1100); }} data-testid="scenery-image"
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-1000 ${loadedUrl === src ? "opacity-100" : "opacity-0"}`} />
      <div className="calm-hide absolute inset-0 bg-gradient-to-r from-transparent via-[#070F18]/10 to-[#070F18]/60" />
      {user && <CalmClock calm={calm} scene={scene} />}
      {user && (
        <div className="calm-hide absolute left-[45vw] top-[14%] z-10 hidden -translate-x-1/2 sm:block">
          <Dismissible id="beach-search" label="beach search"><BeachSearch /></Dismissible>
        </div>
      )}
      {user && sotd && <div className="calm-hide"><SceneGreeting scene={sotd} name={user.name} onKeep={() => setCover(sotd.url)} onDismiss={dismiss} /></div>}
      {user && <SceneControls current={catalogued ? scene.url : ""} bg={catalogued ? scene : null} busy={busy} setCover={setCover} onCalm={onCalm} sound={sound} toggleSound={toggleSound} />}
      {scene.artist && (
        <div className="calm-hide absolute bottom-5 left-6 z-10 hidden lg:block">
          <PhotoInfoCard key={scene.url} bg={scene} align="start">
            <button data-testid="scenery-credit" aria-label="About this scene"
              className="cursor-blue-magnifier max-w-[40vw] truncate rounded-full bg-[#070F18]/50 px-3 py-1 font-mono text-[10px] text-[#C9DCEC] backdrop-blur-md transition-colors hover:text-white">
              {scene.title ? `${tidyTitle(scene.title)} · ` : ""}photo: {scene.artist} · {scene.license}
            </button>
          </PhotoInfoCard>
        </div>
      )}
    </div>
  );
}
