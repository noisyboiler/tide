import { ReactNode, useState } from "react";
import { ExternalLink, MapPin } from "lucide-react";
import * as Popover from "@radix-ui/react-popover";
import { formatCoords, PhotoMap } from "./PhotoMap";
import { TideCurve } from "./TideCurve";
import { usePlaceName } from "../lib/place";
import { NearYouTides } from "./NearYouTides";
import type { Bg } from "./RotatingBackground";

export const tidyTitle = (t: string) => t.replace(/\s+-\s+geograph\.org\.uk.*$/i, "").replace(/\s+-\s+panoramio\b.*$/i, "").replace(/\s*\(\d{1,2}\)\s*$/, "").replace(/\s+,/g, ",").replace(/(\s*\(\d{4,}\)?)+\s*$/, "").replace(/\s*[-–—]{1,2}\s*\d{4}\s*[-–—]{1,2}\s*\d+(\s*\(\w+\))?\s*$/, "").replace(/\s+-\s+\d{3,}$/, "").replace(/^\d{4}[-_.]\d{2}[-_.]\d{2}[\s_-]*(\d{1,3}\s+)?/, "").replace(/\.(jpe?g|png|tiff?)$/i, "").trim() || t;
const clean = (s?: string) => (s || "").replace(/https?:\/\/\S+/g, "").replace(/\s+/g, " ").trim();

export function PhotoInfoCard({ bg, children, align = "end" }: { bg: Bg; children?: ReactNode; align?: "start" | "end" }) {
  const [open, setOpen] = useState(false);
  const place = usePlaceName(open ? bg.lat : undefined, open ? bg.lon : undefined);
  const has = typeof bg.lat === "number" && typeof bg.lon === "number";
  const about = clean(bg.description);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        {children || <button data-testid="landing-map-btn" aria-label="About this photo and where it was taken"
          className="cursor-blue-magnifier block w-36 rounded-lg transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#38BDF8]">
          <PhotoMap lat={bg.lat} lon={bg.lon} testId="landing-photo-map" />
        </button>}
      </Popover.Trigger>
      <Popover.Portal>
      <Popover.Content side="top" align={align} sideOffset={10} data-testid="photo-info-card"
        className="z-50 w-80 rounded-2xl outline-none border border-[#1E3A57] bg-[#0B1724]/95 p-4 text-[#F0F9FF] shadow-2xl backdrop-blur-xl">
        <PhotoMap lat={bg.lat} lon={bg.lon} testId="photo-info-map" />
        <h3 data-testid="photo-info-title" className="mt-3 font-display text-base font-bold leading-snug">{tidyTitle(bg.title)}</h3>
        <p data-testid="photo-info-location" className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-[#38BDF8]">
          <MapPin size={12} />
          {[bg.region, has ? formatCoords(bg.lat as number, bg.lon as number) : "location unknown"].filter(Boolean).join(" · ")}
        </p>
        {place && <p data-testid="photo-info-place" className="mt-0.5 pl-[18px] text-xs text-[#C9DCEC]">{place}</p>}
        <p data-testid="photo-info-description" className="mt-2 line-clamp-5 text-sm leading-relaxed text-[#C9DCEC]">
          {about || "a view from the coast, shared on Wikimedia Commons"}
        </p>
        <TideCurve lat={bg.lat} lon={bg.lon} label="today's tides" testId="photo-info-tides" className="mt-3 text-[#C9DCEC]" moon />
        <NearYouTides className="mt-3 text-[#C9DCEC]" testId="photo-info-you-tides" />
        <div className="mt-3 flex items-center justify-between border-t border-[#1E3A57]/70 pt-2 font-mono text-[10px] text-[#8BA2B9]">
          <span className="truncate">{bg.artist} · {bg.license}</span>
          {bg.page && <a href={bg.page} target="_blank" rel="noreferrer" data-testid="photo-info-source" className="ml-2 flex shrink-0 items-center gap-1 hover:text-[#F0F9FF]">
            source <ExternalLink size={10} />
          </a>}
        </div>
      </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
