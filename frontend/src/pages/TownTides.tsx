import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowDown, ArrowUp, Droplets, MapPin, Sunrise, Sunset, Waves } from "lucide-react";
import { api } from "../lib/api";
import { usePageMeta } from "../lib/seo";

interface Town {
  slug: string; name: string; region: string; country: string; inland: boolean; count: number;
  main: { slug: string; name: string };
  beaches: { slug: string; name: string; lat: number; lon: number; inland?: boolean | null; unnamed?: boolean | null }[];
  tides?: { events: { type: string; time: string; height: number }[]; sunrise?: string; sunset?: string; timezone?: string; date?: string };
  water_temp?: number | null; wave_height?: number | null;
}
interface TopTown { slug: string; name: string; country: string }

export function TopTowns({ title = "tide times in popular towns", limit = 60 }: { title?: string; limit?: number }) {
  const [items, setItems] = useState<TopTown[]>([]);
  useEffect(() => { api<{ items: TopTown[] }>("/top-towns").then((r) => setItems(r.items)).catch(() => {}); }, []);
  if (!items.length) return null;
  return (
    <section data-testid="top-towns" className="mt-12">
      <h2 className="font-mono text-xs uppercase tracking-[0.25em] text-[#7DD3FC]">{title}</h2>
      <ul className="mt-4 flex flex-wrap gap-2">{items.slice(0, limit).map((t) => (
        <li key={t.slug}><Link data-testid={`top-town-${t.slug}`} to={`/tides/${t.slug}`} className="block rounded-full border border-[#1E3A57] px-3 py-1.5 text-sm text-[#C9DCEC] transition-colors hover:border-[#38BDF8] hover:text-white">
          {t.name} <span className="font-mono text-[10px] text-[#577390]">{t.country}</span></Link></li>))}</ul>
    </section>
  );
}

export function TownsIndex() {
  usePageMeta("Tide times today by town · Tide", "High and low tide times today for the towns people search for most, with every beach in each town, sea temperature and sunrise and sunset.", "/tides");
  return (
    <div data-testid="towns-index" className="min-h-screen bg-[#070F18] px-6 py-24 text-[#F0F9FF] sm:px-12">
      <div className="mx-auto max-w-5xl">
        <h1 className="font-display text-4xl font-bold sm:text-5xl lg:text-6xl">Tide times by town</h1>
        <p className="mt-3 text-[#8BA2B9]">today's high and low tides for the towns people look up most, with every beach in town</p>
        <TopTowns title="popular towns" />
        <p className="mt-10 text-sm"><Link to="/beaches" className="text-[#7DD3FC] hover:underline">browse every country and region →</Link></p>
      </div>
    </div>
  );
}

function UnnamedBeaches({ town, list }: { town: string; list: Town["beaches"] }) {
  if (!list.length) return null;
  return (
    <div data-testid="town-unnamed-beaches" className="mt-4 rounded-2xl border border-[#1E3A57] bg-[#0B1724]/60 px-4 py-3">
      <p className="text-sm text-[#C9DCEC]">{list.length} smaller unnamed {list.length === 1 ? "beach" : "beaches"} near {town}</p>
      <p className="mt-2 flex flex-wrap gap-1.5">{list.map((b, i) => (
        <Link key={b.slug} data-testid={`town-unnamed-${i}`} to={`/beach/${b.slug}`} title={`${b.name} · ${b.lat.toFixed(3)}, ${b.lon.toFixed(3)}`}
          className="rounded-full border border-[#1E3A57] px-2.5 py-0.5 font-mono text-[11px] text-[#8BA2B9] transition-colors hover:border-[#38BDF8] hover:text-white">
          {b.inland ? "lake " : ""}beach {i + 1}</Link>))}</p>
    </div>
  );
}

export default function TownTides() {
  const { town = "" } = useParams();
  const [t, setT] = useState<Town | null | undefined>(undefined);
  useEffect(() => { setT(undefined); api<Town>(`/towns/${town}`).then(setT).catch(() => setT(null)); }, [town]);
  const where = t ? [t.name, t.region, t.country].filter(Boolean).join(", ") : "";
  const highs = t?.tides?.events.filter((e) => e.type === "high").map((e) => e.time).join(" and ");
  usePageMeta(t ? (t.inland ? `${t.name} beaches: lake water temperature & weather today · Tide` : `${t.name} tide times today: high & low tide, sea temp · Tide`) : "Tide times by town · Tide",
    t ? (t.inland ? `Lake and river beaches in ${where}, with water temperature and weather.` : `${t.name} tide times today${highs ? `: high tide at ${highs}` : ""}${t.water_temp != null ? `, sea ${t.water_temp.toFixed(0)}°C` : ""}. ${t.count} beaches in ${where} with 7-day tides.`).slice(0, 200) : undefined,
    `/tides/${town}`);
  if (t === undefined) return <div data-testid="town-loading" className="min-h-screen bg-[#070F18] p-24 text-center text-[#8BA2B9]">looking up the tides…</div>;
  if (t === null) return <div data-testid="town-missing" className="min-h-screen bg-[#070F18] p-24 text-center text-[#C9DCEC]">we couldn't find that town · <Link to="/tides" className="text-[#7DD3FC]">all towns</Link></div>;
  return (
    <div data-testid="town-page" className="min-h-screen bg-[#070F18] px-6 py-24 text-[#F0F9FF] sm:px-12">
      <div className="mx-auto max-w-5xl">
        <p className="font-mono text-xs text-[#7DD3FC]"><Link to="/tides" className="hover:underline">tide times by town</Link> · {t.country}</p>
        <h1 data-testid="town-name" className="mt-2 font-display text-4xl font-bold sm:text-5xl lg:text-6xl">{t.name} {t.inland ? "beaches" : "tide times today"}</h1>
        <p className="mt-2 flex items-center gap-1.5 text-sm text-[#C9DCEC]"><MapPin size={14} className="text-[#FF6B6B]" />{where}</p>
        {t.tides && (
          <section data-testid="town-tides" className="mt-8 rounded-3xl border border-[#1E3A57] bg-[#0B1724]/80 p-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#8BA2B9]">today at {t.main.name} · {t.tides.timezone}</p>
            <ul className="mt-3 grid gap-3 sm:grid-cols-4">{t.tides.events.map((e, i) => (
              <li key={i} data-testid={`town-tide-${i}`} className="rounded-2xl bg-[#070F18]/70 p-3">
                <span className={`flex items-center gap-1 font-mono text-[11px] uppercase ${e.type === "high" ? "text-[#38BDF8]" : "text-[#FCD34D]"}`}>{e.type === "high" ? <ArrowUp size={12} /> : <ArrowDown size={12} />}{e.type} tide</span>
                <span className="mt-1 block font-display text-2xl font-semibold">{e.time}</span><span className="font-mono text-[11px] text-[#8BA2B9]">{e.height.toFixed(1)} m</span>
              </li>))}</ul>
            <p className="mt-4 flex flex-wrap gap-4 font-mono text-xs text-[#C9DCEC]">
              {t.water_temp != null && <span className="flex items-center gap-1"><Droplets size={13} className="text-[#38BDF8]" /> sea {t.water_temp.toFixed(1)}°C</span>}
              {t.wave_height != null && <span className="flex items-center gap-1"><Waves size={13} className="text-[#38BDF8]" /> waves {t.wave_height.toFixed(1)} m</span>}
              {t.tides.sunrise && <span className="flex items-center gap-1"><Sunrise size={13} className="text-[#FCD34D]" /> {t.tides.sunrise}</span>}
              {t.tides.sunset && <span className="flex items-center gap-1"><Sunset size={13} className="text-[#FB923C]" /> {t.tides.sunset}</span>}
            </p>
            <Link data-testid="town-main-link" to={`/beach/${t.main.slug}`} className="mt-3 inline-block text-sm text-[#7DD3FC] hover:underline">7-day tide chart for {t.main.name} →</Link>
          </section>
        )}
        <h2 className="mt-12 font-mono text-xs uppercase tracking-[0.25em] text-[#7DD3FC]">{t.count} beaches in {t.name}</h2>
        <ul data-testid="town-beaches" className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{t.beaches.filter((b) => !b.unnamed).map((b) => (
          <li key={b.slug}><Link data-testid={`town-beach-${b.slug}`} to={`/beach/${b.slug}`} className="block rounded-2xl border border-[#1E3A57] px-4 py-3 text-sm transition-colors hover:border-[#38BDF8]">
            {b.name}<span className="block font-mono text-[10px] text-[#577390]">{b.inland ? "lake or river beach" : "tide times, sea temp, swim safety"}</span></Link></li>))}</ul>
        <UnnamedBeaches town={t.name} list={t.beaches.filter((b) => b.unnamed).sort((a, b) => a.lon - b.lon)} />
        <TopTowns title="other towns people look up" limit={24} />
      </div>
    </div>
  );
}
