import { MapPin } from "lucide-react";
import { mediaUrl, Scene } from "../lib/api";
import { formatCoords, PhotoMap } from "./PhotoMap";
import { tidyTitle } from "./PhotoInfoCard";

export function SceneAttachment({ scene }: { scene: Scene }) {
  const has = typeof scene.lat === "number" && typeof scene.lon === "number";
  return (
    <figure data-testid="wave-scene" className="relative my-2.5 overflow-hidden rounded-2xl border border-[#1E3A57]/70">
      <img data-testid="wave-scene-image" src={mediaUrl(scene.url)} alt={scene.title} loading="lazy" className="max-h-[420px] w-full object-cover" />
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#070F18]/90 via-[#070F18]/40 to-transparent p-3 pt-10">
        <div className="flex items-end justify-between gap-3">
          <figcaption className="min-w-0">
            <p data-testid="wave-scene-place" className="flex items-center gap-1.5 truncate text-sm font-semibold text-white"><MapPin size={13} className="shrink-0 text-[#FF6B6B]" />{tidyTitle(scene.title)}</p>
            <p className="mt-0.5 truncate font-mono text-[10px] text-[#C9DCEC]/80">
              {[scene.region, has ? formatCoords(scene.lat as number, scene.lon as number) : "", `photo: ${scene.artist}`].filter(Boolean).join(" · ")}
            </p>
          </figcaption>
          {has && <PhotoMap lat={scene.lat} lon={scene.lon} className="w-24 shrink-0" testId="wave-scene-map" />}
        </div>
      </div>
    </figure>
  );
}
