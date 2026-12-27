import { SURF_TONE, type SurfSafety } from "./BeachWarnings";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, Check, History, Star } from "lucide-react";
import { api } from "../lib/api";

interface Saved { slug: string; name: string; area: string; lat?: number; lon?: number }
type Cond = Record<string, { water_temp?: number | null; score?: number | null; lake?: boolean; surf?: Pick<SurfSafety, "level" | "label">; sport?: { name: string; rating: number } }>;
const read = (key: string): Saved[] => { try { return JSON.parse(localStorage.getItem(key) || "[]"); } catch { return []; } };
const pick = (b: Saved) => ({ slug: b.slug, name: b.name, area: b.area, lat: b.lat, lon: b.lon });

export function rememberBeach(b: Saved) {
  localStorage.setItem("tide-recent", JSON.stringify([pick(b), ...read("tide-recent").filter((x) => x.slug !== b.slug)].slice(0, 5)));
}
export const isFavourite = (slug: string) => read("tide-favs").some((x) => x.slug === slug);
export function toggleFavourite(b: Saved): boolean {
  const favs = read("tide-favs");
  const on = !favs.some((x) => x.slug === b.slug);
  localStorage.setItem("tide-favs", JSON.stringify(on ? [pick(b), ...favs].slice(0, 20) : favs.filter((x) => x.slug !== b.slug)));
  return on;
}

function Chips({ items, cond, prefix }: { items: Saved[]; cond: Cond; prefix: string }) {
  return (
    <div className="mt-2 flex flex-wrap gap-2">{items.map((b, i) => (
      <Link key={b.slug} to={`/beach/${b.slug}`} data-testid={`${prefix}-${i}`} title={b.area}
        className="flex max-w-full items-center rounded-full border border-[#1E3A57] bg-[#0B1724]/80 px-3 py-1.5 text-sm text-[#E6F0F8] backdrop-blur-md transition-colors hover:border-[#38BDF8] hover:text-[#7DD3FC]">
        <span className="max-w-[13rem] truncate">{b.name}</span><span className="ml-1.5 shrink-0 text-[11px] text-[#8BA2B9]">{b.area.split(",").pop()?.trim()}</span>
        {cond[b.slug]?.water_temp != null && <span data-testid={`${prefix}-${i}-temp`} className="ml-2 shrink-0 font-mono text-[11px] text-[#7DD3FC]">{cond[b.slug].water_temp}°</span>}
        {cond[b.slug]?.score != null && <span data-testid={`${prefix}-${i}-swim`} title="swim rating today, out of 100"
          className={`ml-1.5 shrink-0 rounded-full px-1.5 font-mono text-[10px] ${cond[b.slug].score! >= 70 ? "bg-[#4ADE80]/15 text-[#86EFAC]" : cond[b.slug].score! >= 40 ? "bg-[#FBBF24]/15 text-[#FCD34D]" : "bg-[#F87171]/15 text-[#FCA5A5]"}`}>swim {cond[b.slug].score}</span>}
        {cond[b.slug]?.surf && <span data-testid={`${prefix}-${i}-surf`} title="surf safety today for average surfers"
          className={`ml-1.5 shrink-0 rounded-full border px-1.5 font-mono text-[10px] ${SURF_TONE[cond[b.slug].surf!.level]}`}>{cond[b.slug].surf!.label}</span>}
        {cond[b.slug]?.sport && <span data-testid={`${prefix}-${i}-sport`} title="best watersport here today, from the live wind and wave forecast"
          className={`ml-1.5 shrink-0 rounded-full px-1.5 font-mono text-[10px] ${cond[b.slug].sport!.rating >= 5 ? "bg-[#4ADE80] text-[#070F18]" : cond[b.slug].sport!.rating >= 4 ? "bg-[#86EFAC]/20 text-[#86EFAC]" : "bg-[#FBBF24]/15 text-[#FBBF24]"}`}>best today: {cond[b.slug].sport!.name} · {["", "poor", "fair", "ok", "good", "great"][cond[b.slug].sport!.rating]}</span>}
      </Link>))}
    </div>
  );
}

export function RecentBeaches({ className = "" }: { className?: string }) {
  const [favs] = useState(() => read("tide-favs"));
  const [recent] = useState(() => read("tide-recent").filter((r) => !favs.some((f) => f.slug === r.slug)));
  const [cond, setCond] = useState<Cond>({});
  useEffect(() => {
    const slugs = [...favs, ...recent].map((b) => b.slug);
    for (let i = 0; i < slugs.length; i += 5)
      api<{ items: Cond }>(`/recent-conditions?slugs=${slugs.slice(i, i + 5).join(",")}`).then((r) => setCond((c) => ({ ...c, ...(r.items || {}) }))).catch(() => {});
  }, [favs, recent]);
  if (!favs.length && !recent.length) return null;
  return (
    <div className={className}>
      {favs.length > 0 && <section data-testid="favourite-beaches">
        <h2 className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#FCD34D]"><Star size={12} /> your favourite beaches</h2>
        <Chips items={favs} cond={cond} prefix="favourite-beach" />
        <SurfAlerts favs={favs} />
      </section>}
      {recent.length > 0 && <section data-testid="recent-beaches" className={favs.length ? "mt-4" : ""}>
        <h2 className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#7DD3FC]"><History size={12} /> your recent beaches</h2>
        <Chips items={recent} cond={cond} prefix="recent-beach" />
      </section>}
    </div>
  );
}

export function FavouriteButton({ b }: { b: Saved }) {
  const [on, setOn] = useState(() => isFavourite(b.slug));
  useEffect(() => setOn(isFavourite(b.slug)), [b.slug]);
  return (
    <button data-testid="beach-page-favourite" aria-pressed={on} onClick={() => setOn(toggleFavourite(b))} title={on ? "remove from your favourites" : "pin to your favourites on the home page"}
      className={`flex h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors ${on ? "border-[#FCD34D] bg-[#FCD34D]/15 text-[#FCD34D]" : "border-[#1E3A57] bg-[#0B1724]/80 text-[#C9DCEC] hover:border-[#FCD34D] hover:text-[#FCD34D]"}`}>
      <Star size={15} fill={on ? "currentColor" : "none"} /> {on ? "favourite" : "add to favourites"}
    </button>
  );
}

function SurfAlerts({ favs }: { favs: Saved[] }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [sports, setSports] = useState<string[]>(["sewage", "rain", "digest", "surfing"]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const flip = (s: string) => setSports((x) => (x.includes(s) ? x.filter((y) => y !== s) : [...x, s]));
  const send = () => {
    setBusy(true); setMsg(null);
    api<{ status: string }>("/surf-alerts", { method: "POST", json: { email: email.trim(), slugs: favs.map((f) => f.slug), sports } })
      .then((r) => setMsg({ ok: true, text: r.status === "updated" ? "your alerts are updated" : "check your inbox and tap the link to switch your alerts on" }))
      .catch((e) => setMsg({ ok: false, text: e?.message || "couldn't sign you up, please try again" })).finally(() => setBusy(false));
  };
  if (!open) return <button data-testid="surf-alerts-open" onClick={() => setOpen(true)} className="mt-2 flex items-center gap-1.5 font-mono text-[11px] text-[#67E8F9] hover:text-white"><Bell size={12} /> email me about sewage, heavy rain and great surf at these beaches</button>;
  return (
    <div data-testid="surf-alerts-form" className="mt-3 rounded-2xl border border-[#22D3EE]/40 bg-[#06161A]/70 p-3">
      <p className="text-sm text-[#C9DCEC]">we'll email you when sewage is spilling or reported, or heavy rain that can set off spills is on the way, at any of your {favs.length} favourite beach{favs.length === 1 ? "" : "es"}, or when it turns <b>great</b> for your sport in daylight. surfers also get a heads-up the evening before the week's best surf day, and the Sunday roundup sums up the week's surf, rain and sewage</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {["sewage", "rain", "digest", "surfing", "kitesurfing"].map((s) => <button key={s} data-testid={`surf-alerts-${s}`} aria-pressed={sports.includes(s)} onClick={() => flip(s)}
          className={`rounded-full border px-3 py-1 text-xs ${sports.includes(s) ? "border-[#22D3EE] bg-[#22D3EE]/15 text-[#A5F3FC]" : "border-[#1E3A57] text-[#C9DCEC]"}`}>{s === "sewage" ? "sewage spills & reports" : s === "rain" ? "heavy rain warnings" : s === "digest" ? "Sunday roundup" : s}</button>)}
        <input data-testid="surf-alerts-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="your email" className="min-h-9 min-w-[200px] flex-1 rounded-full border border-[#1E3A57] bg-[#070F18] px-3 text-sm outline-none focus:border-[#22D3EE]" />
        <button data-testid="surf-alerts-submit" disabled={busy || !sports.length || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())} onClick={send}
          className="min-h-9 rounded-full bg-[#22D3EE] px-4 text-sm font-semibold text-[#070F18] disabled:opacity-40">alert me</button>
      </div>
      {msg && <p data-testid="surf-alerts-message" className={`mt-2 flex items-center gap-1.5 text-sm ${msg.ok ? "text-[#86EFAC]" : "text-[#FCA5A5]"}`}>{msg.ok && <Check size={14} />}{msg.text}</p>}
    </div>
  );
}
