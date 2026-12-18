import { LocateFixed, MapPinOff, Navigation } from "lucide-react";
import { usePlaceName } from "../lib/place";
import { requestLocation, useMyLocation } from "../lib/location";

export function LocationPrompt({ className = "" }: { className?: string }) {
  const { status, nameLat, nameLon } = useMyLocation();
  const place = usePlaceName(nameLat, nameLon);
  if (status === "granted" && place) {
    return (
      <p data-testid="my-location-name" title="your approximate location, only kept in your browser"
        className={`flex items-start gap-1.5 rounded-lg bg-[#070F18]/55 px-2.5 py-1 font-mono text-[10px] leading-snug text-[#C9DCEC] backdrop-blur-md ${className}`}>
        <Navigation size={10} className="mt-0.5 shrink-0 text-[#38BDF8]" /> <span>you're in {place}</span>
      </p>
    );
  }
  if (status === "prompt") {
    return (
      <button data-testid="share-location-btn" onClick={requestLocation} title="see where you are on the map and tides near you"
        className={`flex items-center gap-1.5 rounded-full bg-[#070F18]/55 px-2.5 py-1 font-mono text-[10px] text-[#C9DCEC] backdrop-blur-md transition-colors hover:text-white ${className}`}>
        <LocateFixed size={11} className="text-[#7DD3FC]" /> show my location
      </button>
    );
  }
  if (status === "denied") {
    return (
      <p data-testid="location-blocked" title="allow location for this site in your browser settings to see yourself on the map"
        className={`flex items-center gap-1.5 rounded-full bg-[#070F18]/55 px-2.5 py-1 font-mono text-[10px] text-[#8BA2B9] backdrop-blur-md ${className}`}>
        <MapPinOff size={11} /> location blocked in browser
      </p>
    );
  }
  return null;
}
