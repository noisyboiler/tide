import { ArrowDown, ArrowUp } from "lucide-react";
import { startMinutes } from "./EventCard";

export interface Turn { type: "low" | "high"; time: string }

const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const gap = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`);

const core = (s: string) => s.toLowerCase().replace(/\b(beach|bay|sands?|cove|the|plage|playa|praia|spiaggia|strand)\b/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export function EventTide({ e, i, walk, where }: { e: { time?: string | null; place?: string | null; tides?: Turn[] | null }; i: number; walk: boolean; where: string }) {
  if (!e.tides?.length) return null;
  const here = core(where);
  if (e.place && here && !core(e.place).includes(here)) return null;
  const at = startMinutes(e.time);
  if (at === null) {
    return (
      <span data-testid={`beach-event-tide-${i}`} className="mt-1 block truncate font-mono text-[10px] text-[#7DD3FC]">
        tides {e.tides.map((t) => `${t.type} ${t.time}`).join(" · ")}
      </span>
    );
  }
  const near = e.tides.reduce((a, b) => (Math.abs(mins(b.time) - at) < Math.abs(mins(a.time) - at) ? b : a));
  const diff = mins(near.time) - at;
  const when = Math.abs(diff) < 10 ? "right at the start" : `${gap(Math.abs(diff))} ${diff > 0 ? "after" : "before"} the start`;
  const good = walk && near.type === "low" && Math.abs(diff) <= 90;
  const bad = walk && near.type === "high" && Math.abs(diff) <= 90;
  const colour = good ? "text-[#6EE7B7]" : bad ? "text-[#FCD34D]" : "text-[#7DD3FC]";
  const Icon = near.type === "low" ? ArrowDown : ArrowUp;
  return (
    <span data-testid={`beach-event-tide-${i}`} className={`mt-1 flex items-start gap-1 font-mono text-[10px] leading-snug ${colour}`}>
      <Icon size={10} className="mt-px shrink-0" /> <span>{near.type} tide {near.time}, {when}{good ? " · good for the shore" : bad ? " · the shore may be covered" : ""}</span>
    </span>
  );
}
