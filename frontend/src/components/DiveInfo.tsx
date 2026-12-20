import { googleMapsUrl } from "../lib/maps";
import { DiveCentre, depthMetres, diveLevel } from "../lib/dive";

export function DiveInfo({ depth, centre, testId }: { depth?: string | null; centre?: DiveCentre | null; testId: string }) {
  const lvl = diveLevel(depth);
  const m = depthMetres(depth);
  return (
    <span data-testid={testId} className="mt-1 block font-mono text-[10px] leading-relaxed text-[#8BA2B9]">
      <span style={{ color: lvl.colour }}>{m != null ? `${m} m · ` : ""}{lvl.label}</span>
      {centre === undefined ? null : centre ? <> · nearest dive centre <a href={centre.website || googleMapsUrl(centre.lat, centre.lon)} target="_blank" rel="noreferrer" data-testid={`${testId}-centre`} className="text-[#7DD3FC] hover:underline">{centre.name}</a> {centre.km} km</> : <> · no dive centre mapped within 50 km</>}
    </span>
  );
}
