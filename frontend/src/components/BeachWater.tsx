import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Droplet, HelpCircle, Newspaper } from "lucide-react";
import { api } from "../lib/api";
import { SpillMonths } from "./SpillMonths";

interface Spill { company: string; water: string | null; km: number; start: string | null; end: string | null }
interface Water {
  level: "danger" | "caution" | "ok" | "rated" | "clear" | "unknown"; year: number; km: number; spills_year: number; months?: number[]; overflows: number; offline: number; rain: { flagged: boolean; warn: boolean; mm24: number | null; mm48: number | null; forecast: string | null } | null; monitored: boolean; spilling: Spill[]; recent: Spill[];
  bathing: { name: string; cls: string | null; year: number | null; hist: [number, string][]; url: string | null; source: string; advice: string | null; latest_sample?: boolean } | null;
}
interface News { items: { title: string; url: string; source: string; date: string | null }[] }

const CLS: Record<string, string> = { Excellent: "#4ADE80", Good: "#86EFAC", Sufficient: "#FCD34D", Poor: "#F87171" };
const LEVEL = {
  danger: { c: "#F87171", Icon: AlertTriangle }, caution: { c: "#FCD34D", Icon: AlertTriangle },
  ok: { c: "#4ADE80", Icon: CheckCircle2 }, clear: { c: "#86EFAC", Icon: CheckCircle2 }, rated: { c: "#86EFAC", Icon: CheckCircle2 }, unknown: { c: "#8BA2B9", Icon: HelpCircle },
};
const ago = (t: string | null) => {
  if (!t) return "";
  const h = (Date.now() - new Date(t).getTime()) / 36e5;
  return h < 1 ? "under an hour ago" : h < 48 ? `${Math.round(h)} h ago` : `${Math.round(h / 24)} days ago`;
};

function headline(w: Water) {
  if (w.spilling.length) return `sewage is spilling from ${w.spilling.length} storm overflow${w.spilling.length > 1 ? "s" : ""} within ${w.km} km right now`;
  if (w.bathing?.advice) return `official advice: ${w.bathing.advice}`;
  if (w.bathing?.cls === "Poor") return "officially rated poor water quality, bathing is advised against";
  if (w.recent.length) return `sewage spilled nearby in the last 48 hours`;
  if (w.rain?.warn) return "heavy rain recently: this beach is officially flagged as affected by rain, so avoid swimming for a day or two";
  if (w.bathing?.cls === "Sufficient") return "water quality is only rated sufficient";
  if (w.level === "ok") return "rated good or better, with no live sewage spills reported nearby";
  if (w.level === "rated") return "rated good or better. no live sewage monitoring here, so check local signs";
  if (w.level === "clear") return "no live sewage spills reported nearby. no official water-quality rating here";
  return "no official water-quality or sewage data for this beach";
}

function SpillRow({ s, now, i }: { s: Spill; now: boolean; i: number }) {
  return (
    <li data-testid={`beach-water-spill-${now ? "now" : "recent"}-${i}`} className="text-xs text-[#C9DCEC]">
      <span className={now ? "text-[#F87171]" : "text-[#FCD34D]"}>{now ? `spilling since ${ago(s.start)}` : `stopped ${ago(s.end)}`}</span>
      {" · "}{s.company}{s.water ? ` into ${s.water}` : ""} · {s.km} km away
    </li>
  );
}

export function BeachWater({ slug, name }: { slug: string; name: string }) {
  const [w, setW] = useState<Water | null>(null);
  const [news, setNews] = useState<News | null>(null);
  useEffect(() => {
    setW(null); setNews(null);
    api<Water>(`/beach-pages/${slug}/water-quality`).then(setW).catch(() => {});
    api<News>(`/beach-pages/${slug}/pollution-news`).then(setNews).catch(() => {});
  }, [slug]);
  if (!w) return null;
  const { c, Icon } = LEVEL[w.level];
  const bw = w.bathing;
  return (
    <section data-testid="beach-water-quality" className="mt-10 rounded-3xl border bg-[#0B1724]/80 p-5 backdrop-blur-xl" style={{ borderColor: `${c}55` }}>
      <h2 className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em] text-[#7DD3FC]"><Droplet size={13} /> pollution & sewage</h2>
      <p data-testid="beach-water-headline" className="mt-3 flex items-start gap-2 font-display text-lg font-semibold leading-snug" style={{ color: c }}><Icon size={20} className="mt-0.5 shrink-0" /> {headline(w)}</p>
      {bw && (
        <div data-testid="beach-water-rating" className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span className="text-[#8BA2B9]">{bw.latest_sample ? "latest sample" : `official rating${bw.year ? ` ${bw.year}` : ""}`}</span>
          <span className="rounded-full px-3 py-0.5 font-semibold text-[#070F18]" style={{ background: bw.cls ? CLS[bw.cls] : "#577390" }}>{bw.cls || "not classified"}</span>
          {bw.hist.slice(1).map(([y, k]) => <span key={y} className="font-mono text-[11px]" style={{ color: CLS[k] }}>{y} {k.toLowerCase()}</span>)}
          <span className="w-full text-[11px] text-[#577390]">{bw.name} · {bw.url ? <a href={bw.url} target="_blank" rel="noreferrer" data-testid="beach-water-source" className="hover:text-white hover:underline">{bw.source}</a> : bw.source}</span>
        </div>
      )}
      {w.rain && (
        <p data-testid="beach-water-rain" className={`mt-3 text-xs ${w.rain.warn ? "text-[#FCD34D]" : "text-[#8BA2B9]"}`}>
          officially flagged as affected by rain · {w.rain.mm48 != null ? `${w.rain.mm24} mm in the last 24 h, ${w.rain.mm48} mm in 48 h` : "rainfall unavailable"}{w.rain.forecast ? ` · official forecast: ${w.rain.forecast.toLowerCase()}` : ""}
          <span className="block text-[10px] text-[#577390]">rain flag from SEPA and EPA Ireland, rainfall from Open-Meteo (CC BY 4.0). rain can wash sewage and farm run-off into the sea</span>
        </p>
      )}
      {(w.spilling.length > 0 || w.recent.length > 0) && <ul className="mt-4 space-y-1">{w.spilling.map((s, i) => <SpillRow key={`n${i}`} s={s} now i={i} />)}{w.recent.map((s, i) => <SpillRow key={`r${i}`} s={s} now={false} i={i} />)}</ul>}
      {w.monitored && w.overflows > 0 && w.months && <SpillMonths months={w.months} year={w.year} km={w.km} />}
      {w.monitored && (
        <p data-testid="beach-water-year" className="mt-3 text-xs text-[#8BA2B9]">
          {w.overflows ? `${w.overflows} storm overflow${w.overflows > 1 ? "s" : ""} within ${w.km} km${w.offline ? ` (${w.offline} offline)` : ""} · ${w.spills_year} spill${w.spills_year === 1 ? "" : "s"} seen in ${w.year} since Tide began tracking` : `no storm overflows within ${w.km} km`}
          <span className="block text-[10px] text-[#577390]">live overflow data from water companies via Stream (CC BY 4.0), Welsh Water and Scottish Water (OGL). counts are partial: each feed only shows recent spills. a spill nearby does not always reach the beach</span>
        </p>
      )}
      {news && news.items.length > 0 && (
        <div data-testid="beach-water-news" className="mt-5 border-t border-[#1E3A57] pt-4">
          <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-[#8BA2B9]"><Newspaper size={11} /> pollution in the news · reports, not official data</p>
          <ul className="mt-2 space-y-1.5">{news.items.map((n, i) => (
            <li key={n.url}><a href={n.url} target="_blank" rel="noreferrer" data-testid={`beach-water-news-${i}`} className="text-sm text-[#C9DCEC] hover:text-white hover:underline">{n.title}</a>
              <span className="ml-2 font-mono text-[10px] text-[#577390]">{[n.source, n.date].filter(Boolean).join(" · ")}</span></li>
          ))}</ul>
        </div>
      )}
      <p className="mt-4 text-[10px] text-[#577390]">{name}: always check local signs before swimming, especially after heavy rain</p>
    </section>
  );
}
