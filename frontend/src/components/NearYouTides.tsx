import { useMyLocation } from "../lib/location";
import { TideCurve } from "./TideCurve";

export function NearYouTides({ className = "", testId = "you-tides" }: { className?: string; testId?: string }) {
  const me = useMyLocation();
  if (me.status !== "granted" || me.lat === undefined) return null;
  return <TideCurve lat={me.lat} lon={me.lon} label="tides near you" testId={testId} className={className} />;
}
