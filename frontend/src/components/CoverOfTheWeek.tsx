import { useEffect, useState } from "react";
import { MapPin } from "lucide-react";
import { api } from "../lib/api";
import { Bg } from "./RotatingBackground";
import { formatCoords, PhotoMap } from "./PhotoMap";

type Cover = Bg & { week: string };

export function CoverOfTheWeek() {
  const [cover, setCover] = useState<Cover | null>(null);
  const [more, setMore] = useState(false);

  useEffect(() => {
    api<Cover>("/cover-of-the-week").then(setCover).catch(() => setCover(null));
  }, []);

  if (!cover) return null;
  const long = (cover.description || "").length > 160;
  return (
    <section data-testid="cover-of-the-week-card" className="overflow-hidden rounded-2xl border border-[#1E3A57]/60 bg-[#0B1724]">
      <a href={cover.page} target="_blank" rel="noreferrer" className="relative block">
        <img src={cover.url.replace("/1920px-", "/960px-")} alt={cover.title} loading="lazy" className="aspect-[16/9] w-full object-cover" data-testid="cover-of-the-week-image" />
        <span className="absolute left-3 top-3 rounded-full bg-[#070F18]/70 px-2.5 py-1 font-mono text-[10px] uppercase tracking-widest text-[#38BDF8] backdrop-blur-md">
          Cover of the week
        </span>
      </a>
      <div className="space-y-3 p-4">
        <h2 className="font-display text-base font-semibold leading-snug" data-testid="cover-of-the-week-title">{cover.title.split(" -- ")[0].replace(/_/g, " ")}</h2>
        {cover.description && (
          <p className={`text-sm text-[#C9DCEC] ${more ? "" : "line-clamp-3"}`} data-testid="cover-of-the-week-story">
            {cover.description}
          </p>
        )}
        {long && (
          <button data-testid="cover-of-the-week-more-btn" onClick={() => setMore(!more)} className="text-xs font-semibold text-[#38BDF8] hover:underline">
            {more ? "Show less" : "Read the story"}
          </button>
        )}
        {typeof cover.lat === "number" && typeof cover.lon === "number" && (
          <div className="flex items-center gap-3">
            <PhotoMap lat={cover.lat} lon={cover.lon} className="w-32 shrink-0" testId="cover-of-the-week-map" />
            <p className="flex items-center gap-1 font-mono text-[11px] text-[#8BA2B9]"><MapPin size={12} className="text-[#FF6B6B]" />{formatCoords(cover.lat, cover.lon)}</p>
          </div>
        )}
        <a href={cover.page} target="_blank" rel="noreferrer" className="block font-mono text-[10px] text-[#577390] hover:text-[#8BA2B9]">
          Photo: {cover.artist} · {cover.license} · Wikimedia Commons
        </a>
      </div>
    </section>
  );
}
