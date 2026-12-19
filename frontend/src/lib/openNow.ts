import OpeningHours from "opening_hours";

const fmt = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

export function openNow(hours?: string | null, utcOffsetSeconds?: number): { open: boolean; text: string } | null {
  if (!hours || utcOffsetSeconds == null) return null;
  try {
    const oh = new OpeningHours(hours, null);
    const local = new Date(Date.now() + utcOffsetSeconds * 1000 + new Date().getTimezoneOffset() * 60000);
    const open = oh.getState(local);
    const next = oh.getNextChange(local);
    const soon = next && next.getTime() - local.getTime() < 6 * 864e5;
    const day = next && next.toDateString() !== local.toDateString() ? `${next.toLocaleDateString("en-GB", { weekday: "short" })} ` : "";
    return { open, text: open ? (soon ? `open now · closes ${day}${fmt(next!)}` : "open now") : soon ? `closed · opens ${day}${fmt(next!)}` : "closed now" };
  } catch {
    return null;
  }
}

export function openAt(hours: string | null | undefined, utcOffsetSeconds: number | undefined, hhmm: string, dayShift = 0): boolean | null {
  if (!hours || utcOffsetSeconds == null) return null;
  try {
    const local = new Date(Date.now() + utcOffsetSeconds * 1000 + new Date().getTimezoneOffset() * 60000);
    const [h, m] = hhmm.split(":").map(Number);
    local.setDate(local.getDate() + dayShift);
    local.setHours(h, m + 15, 0, 0);
    return new OpeningHours(hours, null).getState(local);
  } catch {
    return null;
  }
}

export function localNowMinutes(utcOffsetSeconds: number) {
  const d = new Date(Date.now() + utcOffsetSeconds * 1000 + new Date().getTimezoneOffset() * 60000);
  return d.getHours() * 60 + d.getMinutes();
}
