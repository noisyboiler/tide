import { useEffect, useState } from "react";
import { ArrowRight, Heart } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg, Me, mediaUrl } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Bg, loadBackgrounds } from "./RotatingBackground";
import { PhotoInfoCard, tidyTitle } from "./PhotoInfoCard";

const preload = (src: string) => new Promise<void>((ok, fail) => {
  const img = new Image();
  img.onload = () => ok();
  img.onerror = () => fail(new Error("That photo didn't load, try again"));
  img.src = src;
});

const nextFavourite = (favs: string[], current: string) => favs[(favs.indexOf(current) + 1) % favs.length];

function SceneControls({ current, bg }: { current: string; bg: Bg | null }) {
  const { user, setUser } = useAuth();
  const [busy, setBusy] = useState(false);
  const favs = user?.fav_scenes || [];
  const isFav = favs.includes(current);
  const cycleFavs = favs.filter((u) => u !== current).length > 0;

  const swap = async () => {
    setBusy(true);
    try {
      let url = cycleFavs ? nextFavourite(favs, current) : "";
      if (!url) {
        const list = (await loadBackgrounds()).filter((b) => b.url !== current);
        if (!list.length) throw new Error("No coastal photos to pick from right now");
        url = list[Math.floor(Math.random() * list.length)].url;
      }
      await preload(mediaUrl(url));
      setUser(await api<Me>("/me", { method: "PATCH", json: { coastal_banner: url } }));
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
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

  const pill = "tide-btn flex items-center gap-2 rounded-full border border-[#7DD3FC]/30 bg-[#070F18]/55 px-3.5 py-2 text-xs font-semibold text-[#E0F2FE] backdrop-blur-md transition-colors hover:bg-[#070F18]/80 disabled:opacity-60";
  return (
    <div className="absolute bottom-14 left-6 z-10 hidden items-end gap-3 sm:flex">
      {bg && <PhotoInfoCard key={bg.url} bg={bg} align="start" />}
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
    </div>
  );
}

export function SceneryBackdrop() {
  const { user } = useAuth();
  const [list, setList] = useState<Bg[]>([]);
  const [fallback, setFallback] = useState<Bg | null>(null);
  const [loadedUrl, setLoadedUrl] = useState("");
  const own = user?.banner || "";

  useEffect(() => {
    loadBackgrounds().then(setList);
  }, []);
  useEffect(() => {
    if (own) return;
    api<Bg>("/cover-of-the-week").then(setFallback).catch(() => {});
  }, [own]);

  const scene: Bg | null = own
    ? list.find((b) => b.url === own) || { url: own, title: "", artist: user?.banner_credit?.artist || "", license: user?.banner_credit?.license || "", page: user?.banner_credit?.page || "" }
    : fallback;
  if (!scene) return <div className="fixed inset-0 bg-[#070F18]" />;
  const src = mediaUrl(scene.url);
  const catalogued = list.some((b) => b.url === scene.url);
  return (
    <div className="fixed inset-0" data-testid="scenery-backdrop">
      <div className="absolute inset-0 bg-[#070F18]" />
      <img src={src} alt={scene.title || "Your coastal cover"} key={src} onLoad={() => setLoadedUrl(src)} data-testid="scenery-image"
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-1000 ${loadedUrl === src ? "opacity-100" : "opacity-0"}`} />
      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-[#070F18]/10 to-[#070F18]/60" />
      {user && <SceneControls current={catalogued ? scene.url : ""} bg={catalogued ? scene : null} />}
      {scene.artist && (
        <div className="absolute bottom-5 left-6 z-10 hidden lg:block">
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
