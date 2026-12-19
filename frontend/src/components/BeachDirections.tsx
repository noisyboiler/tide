import { Navigation } from "lucide-react";
import { useMyLocation } from "../lib/location";
import { track } from "../lib/track";

const km = (a: [number, number], b: [number, number]) => {
  const r = Math.PI / 180, dLa = (b[0] - a[0]) * r, dLo = (b[1] - a[1]) * r;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLo / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export function BeachDirections({ name, lat, lon }: { name: string; lat: number; lon: number }) {
  const me = useMyLocation();
  const here = me.status === "granted" && me.lat !== undefined && me.lon !== undefined ? ([me.lat, me.lon] as [number, number]) : null;
  const away = here ? km(here, [lat, lon]) : null;
  const href = isIos()
    ? `https://maps.apple.com/?daddr=${lat},${lon}&q=${encodeURIComponent(name)}`
    : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;
  return (
    <a data-testid="beach-directions-btn" href={href} target="_blank" rel="noreferrer" onClick={() => track("beach_directions", { beach_name: name, has_origin: !!here })}
      aria-label={`Directions to ${name}${away != null ? `, about ${Math.round(away)} km away` : ""}`}
      className="tide-btn flex h-12 items-center gap-2 rounded-full border border-[#38BDF8]/50 bg-[#38BDF8]/15 px-5 text-sm font-semibold text-[#E0F2FE] backdrop-blur-md transition-colors hover:bg-[#38BDF8]/25">
      <Navigation size={15} className="text-[#7DD3FC]" />
      <span className="flex flex-col items-start leading-tight">
        directions
        {away != null && <span data-testid="beach-directions-distance" className="font-mono text-[10px] font-normal text-[#BAE6FD]">{away < 1 ? "you're here" : `${away < 10 ? away.toFixed(1) : Math.round(away)} km from you`}</span>}
      </span>
    </a>
  );
}
