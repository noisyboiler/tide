import { useEffect, useState } from "react";
import { Moon, MoonStar } from "lucide-react";
import { api } from "../lib/api";

interface MoonData { phase: string; illumination: number; waxing: boolean; moonrise: string | null; moonset: string | null; spring_tides: boolean; night_lows: { date: string; time: string; height?: number | null }[]; timezone: string }

function MoonDisc({ lit, waxing, south, size = 40 }: { lit: number; waxing: boolean; south: boolean; size?: number }) {
  const k = lit / 100, rx = Math.abs(1 - 2 * k) * 20, right = waxing !== south;
  const outer = right ? "M20 0 A20 20 0 0 1 20 40" : "M20 0 A20 20 0 0 0 20 40";
  const inner = `A${rx} 20 0 0 ${(k > 0.5) === right ? 1 : 0} 20 0`;
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden data-testid={size === 40 ? "moon-disc" : undefined}>
      <circle cx="20" cy="20" r="20" fill="#1E3A57" />
      {k > 0.02 && <path d={`${outer} ${inner}`} fill="#F1F5F9" />}
      {k >= 0.98 && <circle cx="20" cy="20" r="20" fill="#F1F5F9" />}
    </svg>
  );
}

const SYNODIC = 29.530588853;
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
const NAMES = ["new moon", "waxing crescent", "first quarter", "waxing gibbous", "full moon", "waning gibbous", "last quarter", "waning crescent"];

function moonOn(d: Date) {
  const age = (((d.getTime() - NEW_MOON) / 86400000) % SYNODIC + SYNODIC) % SYNODIC;
  const lit = Math.round(((1 - Math.cos((2 * Math.PI * age) / SYNODIC)) / 2) * 100);
  const name = NAMES[Math.floor(((age / SYNODIC) * 8 + 0.5)) % 8];
  const fromPeak = Math.min(age, Math.abs(age - SYNODIC / 2), SYNODIC - age);
  const afterPeak = age <= 2.5 || (age >= SYNODIC / 2 && age <= SYNODIC / 2 + 2.5) || age >= SYNODIC - 0.5;
  return { lit, waxing: age < SYNODIC / 2, name, spring: afterPeak && fromPeak <= 2.5, peak: fromPeak < 0.5 };
}

function MoonCalendar({ south }: { south: boolean }) {
  const start = new Date();
  start.setHours(12, 0, 0, 0);
  const days = Array.from({ length: 30 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  return (
    <div data-testid="moon-calendar" className="mt-3 rounded-xl border border-[#C4B5FD]/20 bg-[#070F18]/60 p-3">
      <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
        {days.map((d, i) => {
          const m = moonOn(d);
          return (
            <div key={i} data-testid={`moon-day-${i}`} title={`${m.name}${m.spring ? " · spring tides" : ""}`}
              className={`flex flex-col items-center rounded-lg px-1 py-1.5 ${m.spring ? "bg-[#C4B5FD]/15 ring-1 ring-[#C4B5FD]/40" : ""}`}>
              <span className="font-mono text-[9px] text-[#8BA2B9]">{d.toLocaleDateString("en-GB", { weekday: "narrow", day: "numeric" })}</span>
              <span className="my-1"><MoonDisc lit={m.lit} waxing={m.waxing} south={south} size={20} /></span>
              <span className="h-3 font-mono text-[8px] text-[#DDD6FE]">{m.peak ? (m.lit > 50 ? "full" : "new") : ""}</span>
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-[11px] text-[#8BA2B9]"><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-[#C4B5FD]/40 align-middle" />spring tides, with the biggest range, usually arrive a day or two after a new or full moon. a guide from the moon's cycle, check the tide times above for each day</p>
    </div>
  );
}

const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric" });

const PHASES: [string, string][] = [
  ["new moon", "the moon sits between the Earth and the Sun, so its lit side faces away and it is almost invisible"],
  ["waxing crescent", "a thin sliver of light that grows each night. waxing means growing"],
  ["first quarter", "half the disc is lit. it is a quarter of the way round its orbit, not a quarter lit"],
  ["waxing gibbous", "more than half lit and still growing. gibbous comes from the Latin for humped"],
  ["full moon", "the Earth sits between the Sun and the moon, so the whole face is lit"],
  ["waning gibbous", "more than half lit but shrinking. waning means shrinking"],
  ["last quarter", "the other half of the disc is lit, three quarters of the way round its orbit"],
  ["waning crescent", "a thin sliver that shrinks each morning before the next new moon"],
];

function MoonNames() {
  return (
    <div data-testid="moon-names" className="mt-3 rounded-xl border border-[#C4B5FD]/20 bg-[#070F18]/60 p-3">
      <ul className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
        {PHASES.map(([n, t]) => <li key={n} className="text-xs text-[#C9DCEC]"><b className="text-[#DDD6FE]">{n}</b>: {t}</li>)}
      </ul>
      <p className="mt-2 text-[11px] text-[#8BA2B9]">new and full moons bring spring tides with the biggest range, and quarter moons bring smaller neap tides.{" "}
        <a href="https://en.wikipedia.org/wiki/Lunar_phase" target="_blank" rel="noreferrer" data-testid="moon-names-link" className="text-[#C4B5FD] hover:underline">more on lunar phases</a></p>
    </div>
  );
}

export function MoonTides({ slug, lat }: { slug: string; lat: number }) {
  const [d, setD] = useState<MoonData | null>(null);
  const [names, setNames] = useState(false);
  const [month, setMonth] = useState(false);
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
            <p className="font-mono text-[11px] text-[#8BA2B9]">{d.illumination}% lit · <button data-testid="moon-names-toggle" onClick={() => setNames((v) => !v)} className="text-[#C4B5FD] underline-offset-2 hover:underline">what do the names mean?</button> · <button data-testid="moon-month-toggle" onClick={() => setMonth((v) => !v)} className="text-[#C4B5FD] underline-offset-2 hover:underline">{month ? "hide month" : "month view"}</button></p>
          </div>
        </div>
        {d.moonrise && <p data-testid="moonrise" className="flex items-center gap-2 text-sm"><MoonStar size={15} className="text-[#C4B5FD]" /> moonrise <b className="font-mono">{d.moonrise}</b></p>}
        {d.moonset && <p data-testid="moonset" className="flex items-center gap-2 text-sm"><Moon size={15} className="text-[#8BA2B9]" /> moonset <b className="font-mono">{d.moonset}</b></p>}
        {d.spring_tides && <span data-testid="spring-tides" className="rounded-full bg-[#C4B5FD]/15 px-2.5 py-0.5 font-mono text-[10px] text-[#DDD6FE]">spring tides: bigger range than usual</span>}
      </div>
      {names && <MoonNames />}
      {month && <MoonCalendar south={lat < 0} />}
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
