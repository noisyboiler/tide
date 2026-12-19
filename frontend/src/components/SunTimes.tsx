import { useEffect, useState } from "react";
import { Sun, Sunrise, Sunset } from "lucide-react";
import { api } from "../lib/api";

interface SunData { timezone: string; sunrise: string | null; sunset: string | null; golden_morning: [string, string] | null; golden_evening: [string, string] | null; polar: "day" | "night" | null; golden_now: boolean }

export function SunTimes({ slug }: { slug: string }) {
  const [d, setD] = useState<SunData | null>(null);
  useEffect(() => {
    let live = true;
    setD(null);
    api<SunData>(`/beach-pages/${slug}/sun`).then((r) => live && setD(r)).catch(() => {});
    return () => { live = false; };
  }, [slug]);
  if (!d) return null;
  const tz = d.timezone ? ` ${d.timezone}` : "";
  return (
    <section data-testid="beach-sun-times" className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl border border-[#FB923C]/25 bg-[#0B1724]/70 px-5 py-3 backdrop-blur-md">
      {d.polar ? (
        <p className="flex items-center gap-2 text-sm text-[#FDBA74]"><Sun size={15} /> {d.polar === "day" ? "the sun doesn't set here today" : "the sun doesn't rise here today"}</p>
      ) : (
        <>
          {d.sunrise && <p data-testid="beach-sunrise" className="flex items-center gap-2 text-sm"><Sunrise size={15} className="text-[#FCD34D]" /> sunrise <b className="font-mono">{d.sunrise}</b></p>}
          {d.sunset && <p data-testid="beach-sunset" className="flex items-center gap-2 text-sm"><Sunset size={15} className="text-[#FB923C]" /> sunset <b className="font-mono">{d.sunset}</b></p>}
          {d.golden_evening && (
            <p data-testid="beach-golden-hour" className="flex items-center gap-2 text-sm text-[#FDBA74]"><Sun size={15} /> golden hour <b className="font-mono">{d.golden_evening[0]}–{d.golden_evening[1]}</b>
              {d.golden_morning && <span className="font-mono text-[11px] text-[#8BA2B9]">· morning {d.golden_morning[0]}–{d.golden_morning[1]}</span>}
            </p>
          )}
          {d.golden_now && <span data-testid="beach-golden-now" className="rounded-full bg-[#FB923C]/20 px-2.5 py-0.5 font-mono text-[10px] text-[#FDBA74]">golden hour now</span>}
        </>
      )}
      <span className="font-mono text-[10px] text-[#577390]">local time{tz}</span>
    </section>
  );
}
