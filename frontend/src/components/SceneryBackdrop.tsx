import { useEffect, useState } from "react";
import { api, mediaUrl } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { Bg } from "./RotatingBackground";

interface Scene {
  url: string;
  title?: string;
  credit?: { artist: string; license: string; page: string } | null;
}

export function SceneryBackdrop() {
  const { user } = useAuth();
  const [fallback, setFallback] = useState<Scene | null>(null);
  const [loaded, setLoaded] = useState(false);
  const own: Scene | null = user?.banner ? { url: mediaUrl(user.banner), credit: user.banner_credit } : null;

  useEffect(() => {
    if (own) return;
    api<Bg>("/cover-of-the-week")
      .then((c) => setFallback({ url: c.url, title: c.title, credit: { artist: c.artist, license: c.license, page: c.page } }))
      .catch(() => {});
  }, [own?.url]); // eslint-disable-line react-hooks/exhaustive-deps

  const scene = own || fallback;
  useEffect(() => setLoaded(false), [scene?.url]);
  if (!scene) return <div className="fixed inset-0 bg-[#070F18]" />;
  return (
    <div className="fixed inset-0" data-testid="scenery-backdrop">
      <div className="absolute inset-0 bg-[#070F18]" />
      <img src={scene.url} alt={scene.title || "Your coastal cover"} onLoad={() => setLoaded(true)} data-testid="scenery-image"
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-1000 ${loaded ? "opacity-100" : "opacity-0"}`} />
      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-[#070F18]/10 to-[#070F18]/60" />
      {scene.credit && (
        <a href={scene.credit.page} target="_blank" rel="noreferrer" data-testid="scenery-credit"
          className="absolute bottom-5 left-6 z-10 hidden max-w-[40vw] truncate rounded-full bg-[#070F18]/50 px-3 py-1 font-mono text-[10px] text-[#C9DCEC] backdrop-blur-md hover:text-white lg:block">
          {scene.title ? `${scene.title} · ` : ""}photo: {scene.credit.artist} · {scene.credit.license}
        </a>
      )}
    </div>
  );
}
