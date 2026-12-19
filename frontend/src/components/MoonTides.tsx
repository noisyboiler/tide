import { useEffect, useState } from "react";
import { Moon, MoonStar } from "lucide-react";
import { api } from "../lib/api";

interface MoonData { phase: string; illumination: number; waxing: boolean; moonrise: string | null; moonset: string | null; spring_tides: boolean; night_lows: { date: string; time: string; height?: number | null }[]; timezone: string }

function MoonDisc({ lit, waxing, south }: { lit: number; waxing: boolean; south: boolean }) {
  const k = lit / 100, rx = Math.abs(1 - 2 * k) * 20, right = waxing !== south;
  const outer = right ? "M20 0 A20 20 0 0 1 20 40" : "M20 0 A20 20 0 0 0 20 40";
  const inner = `A${rx} 20 0 0 ${(k > 0.5) === right ? 1 : 0} 20 0`;
  return (
    <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden data-testid="moon-disc">
      <circle cx="20" cy="20" r="20" fill="#1E3A57" />
      {k > 0.02 && <path d={`${outer} ${inner}`} fill="#F1F5F9" />}
      {k >= 0.98 && <circle cx="20" cy="20" r="20" fill="#F1F5F9" />}
    </svg>
  );
}

const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric" });

export function MoonTides({ slug, lat }: { slug: string; lat: number }) {
  const [d, setD] = useState<MoonData | null>(null);
  useEffect(() => {
    let live = true;
    setD(null);
    api<MoonData>(`/beach-pages/${slug}/moon`).then((r) => live && setD(r)).catch(() => {});
    return () => { live = false; };
  }, [slug]);
  if (!d) return null;
  return (
    <section data-testid="beach-moon" className="mt-4 rounded-2xl border border-[#C4B5FD]/20 bg-[#0B1724]/70 px-5 py-4 backdrop-blur-md">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex items-center gap-3">
          <MoonDisc lit={d.illumination} waxing={d.waxing} south={lat < 0} />
          <div>
            <p data-testid="moon-phase" className="font-display font-semibold">{d.phase}</p>
            <p className="font-mono text-[11px] text-[#8BA2B9]">{d.illumination}% lit</p>
          </div>
        </div>
        {d.moonrise && <p data-testid="moonrise" className="flex items-center gap-2 text-sm"><MoonStar size={15} className="text-[#C4B5FD]" /> moonrise <b className="font-mono">{d.moonrise}</b></p>}
        {d.moonset && <p data-testid="moonset" className="flex items-center gap-2 text-sm"><Moon size={15} className="text-[#8BA2B9]" /> moonset <b className="font-mono">{d.moonset}</b></p>}
        {d.spring_tides && <span data-testid="spring-tides" className="rounded-full bg-[#C4B5FD]/15 px-2.5 py-0.5 font-mono text-[10px] text-[#DDD6FE]">spring tides: bigger range than usual</span>}
      </div>
      {d.night_lows.length > 0 && (
        <div className="mt-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#C4B5FD]">night-time low tides this week</p>
          <div data-testid="night-lows" className="mt-2 flex flex-wrap gap-2">
            {d.night_lows.map((l) => (
              <span key={`${l.date}-${l.time}`} className="rounded-lg border border-[#1E3A57] bg-[#070F18]/60 px-2.5 py-1 font-mono text-[11px] text-[#C9DCEC]">
                {day(l.date)} <b className="text-[#F0F9FF]">{l.time}</b>
              </span>
            ))}
          </div>
          <p className="mt-2 text-[10px] text-[#577390]">low tide after sunset or before sunrise, local time{d.timezone ? ` ${d.timezone}` : ""}. take a torch and check the tide before rock-pooling at night</p>
        </div>
      )}
    </section>
  );
}
