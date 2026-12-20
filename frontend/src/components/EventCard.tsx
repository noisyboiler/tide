import { CalendarDays, CalendarPlus, ExternalLink, Flame, Footprints, PartyPopper, Recycle, Sailboat, Trophy, Waves } from "lucide-react";
import { EventTide, Turn } from "./EventTide";
import { track } from "../lib/track";

export interface Ev { name: string; date: string; end_date?: string | null; time?: string | null; place?: string | null; kind?: string | null; url: string; source?: string | null; tides?: Turn[] | null; tides_by_date?: Record<string, Turn[]> | null }

export const fmtDay = (d?: string | null) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) : "");
const esc = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");
const ymd = (d: string) => d.replace(/-/g, "");
const nextDay = (d: string) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10); };

export function startMinutes(time?: string | null) {
  const m = (time || "").match(/(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?/i);
  const suffix = m?.[3] || (/[-–—]|\bto\b/i.test(time || "") ? (time || "").match(/(am|pm|a\.m\.|p\.m\.)\s*$/i)?.[1] : undefined);
  if (!m || (!m[2] && !suffix)) return null;
  let h = Number(m[1]);
  if (suffix) h = (h % 12) + (suffix[0].toLowerCase() === "p" ? 12 : 0);
  return h > 23 ? null : h * 60 + Number(m[2] || 0);
}
const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}${String(m % 60).padStart(2, "0")}00`;

export function icsFor(e: Ev, where: string, tz?: string | null) {
  const s0 = startMinutes(e.time);
  const rest = (e.time || "").split(/[-–—]|\bto\b/i)[1];
  const e0 = rest ? startMinutes(rest) : null;
  let span: string[];
  if (s0 !== null) {
    const start = hhmm(s0);
    const end = hhmm(e0 !== null && e0 > s0 ? e0 : Math.min(s0 + 120, 23 * 60 + 59));
    const z = tz ? `;TZID=${tz}` : "";
    span = [`DTSTART${z}:${ymd(e.date)}T${start}`, `DTEND${z}:${ymd(e.date)}T${end}`];
  } else {
    span = [`DTSTART;VALUE=DATE:${ymd(e.date)}`, `DTEND;VALUE=DATE:${ymd(nextDay(e.end_date || e.date))}`];
  }
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Tide//local events//EN", "BEGIN:VEVENT",
    `UID:${ymd(e.date)}-${e.name.replace(/\W+/g, "").slice(0, 40)}@tide.cool`, `DTSTAMP:${stamp}`, ...span,
    `SUMMARY:${esc(e.name)}`, `LOCATION:${esc(e.place || where)}`, `URL:${e.url}`,
    `DESCRIPTION:${esc(`Found on ${e.source || new URL(e.url).hostname}: ${e.url}\nCheck details with the organiser before you go.`)}`,
    "END:VEVENT", "END:VCALENDAR"].join("\r\n");
}

function addToCalendar(e: Ev, where: string, tz?: string | null) {
  track("event_add_calendar", { event_name: e.name });
  const url = URL.createObjectURL(new Blob([icsFor(e, where, tz)], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${e.name.replace(/[^\w\s-]/g, "").trim().slice(0, 60) || "event"}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const KINDS = [
  { re: /clean|litter|plastic/i, Icon: Recycle, label: "beach clean", c: "#6EE7B7" },
  { re: /swim|dip|plunge|lunge|wallow|splash/i, Icon: Waves, label: "swim", c: "#7DD3FC" },
  { re: /walk|fossil|rock ?pool|ramble|nature|wildlife/i, Icon: Footprints, label: "walk", c: "#FCD34D" },
  { re: /bonfire|fire|firework/i, Icon: Flame, label: "bonfire", c: "#FB923C" },
  { re: /regatta|sail|boat|kayak|paddle|row/i, Icon: Sailboat, label: "on the water", c: "#93C5FD" },
  { re: /race|run|surf|volleyball|football|cricket|sport|competition/i, Icon: Trophy, label: "sport", c: "#C4B5FD" },
  { re: /festival|market|fair|party|carnival|celebrat|music|concert|christmas|festive/i, Icon: PartyPopper, label: "festival", c: "#F9A8D4" },
];
export const eventKind = (e: Ev) => KINDS.find((k) => k.re.test(`${e.kind || ""} ${e.name}`)) || { Icon: CalendarDays, label: "event", c: "#F9A8D4" };

export function EventCard({ e, i, where, tz }: { e: Ev; i: number; where: string; tz?: string | null }) {
  const d = fmtDay(e.date).split(" ");
  const k = eventKind(e);
  return (
    <div data-testid={`beach-event-${i}`} className="group flex min-w-0 gap-3 rounded-2xl border border-[#1E3A57] bg-[#0B1724] p-3 transition-colors hover:border-[#F472B6]">
      <span className="flex w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-[#F472B6]/10 py-2 text-center">
        <span className="font-mono text-[10px] uppercase text-[#F9A8D4]">{d[0]}</span>
        <span className="font-display text-xl font-bold leading-none">{e.date.slice(8)}</span>
        <span className="font-mono text-[10px] text-[#F9A8D4]">{d[2]}</span>
      </span>
      <a href={e.url} target="_blank" rel="noreferrer" data-testid={`beach-event-link-${i}`} className="min-w-0 flex-1">
        <span data-testid={`beach-event-kind-${i}`} className="mb-1 inline-flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.15em]" style={{ color: k.c }}><k.Icon size={12} /> {k.label}</span>
        <span className="line-clamp-2 text-sm font-semibold group-hover:text-[#FBCFE8]">{e.name}</span>
        <span className="mt-0.5 block truncate text-[11px] text-[#C9DCEC]">{[e.time, e.place].filter(Boolean).join(" · ")}{e.end_date && e.end_date !== e.date ? ` · until ${fmtDay(e.end_date)}` : ""}</span>
        <EventTide e={e} i={i} walk={k.label === "walk"} where={where} />
        <span className="mt-1 flex items-center gap-1 truncate font-mono text-[10px] text-[#577390]">from {e.source || new URL(e.url).hostname} <ExternalLink size={10} /></span>
      </a>
      <button data-testid={`beach-event-calendar-${i}`} onClick={() => addToCalendar(e, where, tz)} aria-label={`Add ${e.name} to your calendar`} title="add to calendar"
        className="flex h-9 w-9 shrink-0 items-center justify-center self-center rounded-full border border-[#1E3A57] text-[#F9A8D4] transition-colors hover:border-[#F472B6] hover:bg-[#F472B6]/10">
        <CalendarPlus size={15} />
      </button>
    </div>
  );
}
