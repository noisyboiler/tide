import { useEffect, useState } from "react";
import { Shuffle } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg, Me, mediaUrl } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Bg, loadBackgrounds } from "./RotatingBackground";

const preload = (src: string) => new Promise<void>((ok, fail) => {
  const img = new Image();
  img.onload = () => ok();
  img.onerror = () => fail(new Error("That photo didn't load, try again"));
  img.src = src;
});

function ChangeSceneButton() {
  const { user, setUser } = useAuth();
  const [busy, setBusy] = useState(false);
  const swap = async () => {
    setBusy(true);
    try {
      const list = (await loadBackgrounds()).filter((b) => b.url !== user?.banner);
      if (!list.length) throw new Error("No coastal photos to pick from right now");
      const pick = list[Math.floor(Math.random() * list.length)];
      await preload(mediaUrl(pick.url));
      setUser(await api<Me>("/me", { method: "PATCH", json: { coastal_banner: pick.url } }));
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="absolute bottom-14 left-6 z-10 hidden sm:block">
    <button data-testid="change-scene-btn" onClick={swap} disabled={busy} aria-label="Change scene"
      className="tide-btn cursor-tide-logo group flex items-center gap-2 rounded-full border border-[#7DD3FC]/30 bg-[#070F18]/55 px-3.5 py-2 text-xs font-semibold text-[#E0F2FE] backdrop-blur-md transition-colors hover:bg-[#070F18]/80 disabled:opacity-60">
      <Shuffle size={14} className={`text-[#7DD3FC] transition-transform duration-300 group-hover:rotate-180 ${busy ? "animate-spin" : ""}`} />
      {busy ? "finding a new view…" : "change scene"}
    </button>
    </div>
  );
}

interface Scene {
  url: string;
  title?: string;
  credit?: { artist: string; license: string; page: string } | null;
}

export function SceneryBackdrop() {
  const { user } = useAuth();
  const [fallback, setFallback] = useState<Scene | null>(null);
  const [loadedUrl, setLoadedUrl] = useState("");
  const own: Scene | null = user?.banner ? { url: mediaUrl(user.banner), credit: user.banner_credit } : null;

  useEffect(() => {
    if (own) return;
    api<Bg>("/cover-of-the-week")
      .then((c) => setFallback({ url: c.url, title: c.title, credit: { artist: c.artist, license: c.license, page: c.page } }))
      .catch(() => {});
  }, [own?.url]); // eslint-disable-line react-hooks/exhaustive-deps

  const scene = own || fallback;
  if (!scene) return <div className="fixed inset-0 bg-[#070F18]" />;
  return (
    <div className="fixed inset-0" data-testid="scenery-backdrop">
      <div className="absolute inset-0 bg-[#070F18]" />
      <img src={scene.url} alt={scene.title || "Your coastal cover"} key={scene.url} onLoad={() => setLoadedUrl(scene.url)} data-testid="scenery-image"
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-1000 ${loadedUrl === scene.url ? "opacity-100" : "opacity-0"}`} />
      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-[#070F18]/10 to-[#070F18]/60" />
      {user && <ChangeSceneButton />}
      {scene.credit && (
        <a href={scene.credit.page} target="_blank" rel="noreferrer" data-testid="scenery-credit"
          className="absolute bottom-5 left-6 z-10 hidden max-w-[40vw] truncate rounded-full bg-[#070F18]/50 px-3 py-1 font-mono text-[10px] text-[#C9DCEC] backdrop-blur-md hover:text-white lg:block">
          {scene.title ? `${scene.title} · ` : ""}photo: {scene.credit.artist} · {scene.credit.license}
        </a>
      )}
    </div>
  );
}
