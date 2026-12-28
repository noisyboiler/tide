import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { nudeMode } from "../lib/secret";

const RAINBOW = "linear-gradient(90deg,#E40303,#FF8C00,#FFED00,#008026,#004DFF,#750787)";

export function RainbowBadge({ source, testId, short = false }: { source?: string | null; testId: string; short?: boolean }) {
  if (!source || !nudeMode()) return null;
  return (
    <span data-testid={testId} title={`LGBTQ+ friendly · source: ${source}`} className="inline-flex shrink-0 items-center gap-1 rounded-full p-[1.5px]" style={{ background: RAINBOW }}>
      <span className="rounded-full bg-[#070F18] px-2 py-0.5 font-mono text-[9px] font-semibold text-white">LGBTQ+{short ? "" : " friendly"}</span>
    </span>
  );
}

export function BeachRainbow({ lat, lon }: { lat: number; lon: number }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => { if (nudeMode()) api<{ lgbtq: string | null }>(`/naturist-lgbtq?lat=${lat}&lon=${lon}`).then((r) => setSrc(r.lgbtq)).catch(() => {}); }, [lat, lon]);
  return <RainbowBadge source={src} testId="beach-page-rainbow" />;
}

export const rainbowPinHtml = `<span class="tide-acc" style="background:${RAINBOW};font:700 11px monospace;color:#fff;text-shadow:0 0 2px #000">N</span>`;
