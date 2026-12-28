import { useEffect, useMemo, useState } from "react";
import { Shuffle, Sun } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { api } from "../lib/api";
import { nudeMode } from "../lib/secret";
import { PhotoViewer, picCredit } from "./PhotoViewer";

interface Treat { key: string; slug: string; name: string; short: string; lat: number; lon: number; text: string; img: string; alt: string; credit: string; src: string }
interface Pic { url: string; title: string; artist: string | null; license: string | null; page: string | null }

const TREATS: Treat[] = [
  { key: "studland", lat: 50.66, lon: -1.95, slug: "knoll-beach-studland", name: "Studland Naturist Beach", short: "Studland",
    text: "a long clothing-optional stretch of soft sand on the National Trust's Studland Bay in Dorset, one of Britain's best-known naturist beaches. dunes behind, shallow water in front, and views to Old Harry Rocks",
    img: "https://upload.wikimedia.org/wikipedia/commons/4/4d/Nudist_Beach_Warning%2C_Studland_-_geograph.org.uk_-_415106.jpg", alt: "Sign on Studland beach: naturists area starts 900 metres from this point",
    credit: "© Robin Lucas, CC BY-SA 2.0", src: "https://commons.wikimedia.org/wiki/File:Nudist_Beach_Warning,_Studland_-_geograph.org.uk_-_415106.jpg" },
  { key: "brighton", lat: 50.817, lon: -0.115, slug: "beach-near-brighton", name: "Brighton Naturist Beach", short: "Brighton",
    text: "Britain's first official naturist beach, opened in 1980 on the shingle east of Brighton Palace Pier. a short walk from the city, with the Regency terraces right behind you",
    img: "https://upload.wikimedia.org/wikipedia/commons/e/ec/Naturist_Beach_-_geograph.org.uk_-_1117450.jpg", alt: "Sign on Brighton beach marking the boundary of the naturist beach",
    credit: "© Simon Carey, CC BY-SA 2.0", src: "https://commons.wikimedia.org/wiki/File:Naturist_Beach_-_geograph.org.uk_-_1117450.jpg" },
  { key: "wreck", lat: 49.262, lon: -123.262, slug: "wreck-beach-metro-vancouver", name: "Wreck Beach, Vancouver", short: "Wreck Beach",
    text: "North America's largest clothing-optional beach, reached by 473 steps down through the forest below the University of British Columbia. famous for its relaxed crowd and its sunsets",
    img: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cc/Sunset_at_Wreck_Beach.jpg/1280px-Sunset_at_Wreck_Beach.jpg", alt: "Sunset over the sea at Wreck Beach",
    credit: "© Iateabottle, CC BY 4.0", src: "https://commons.wikimedia.org/wiki/File:Sunset_at_Wreck_Beach.jpg" },
  { key: "blacks", lat: 32.889, lon: -117.253, slug: "black-s-beach-comte-de-san-diego", name: "Black's Beach, San Diego", short: "Black's Beach",
    text: "two miles of sand below the 90-metre Torrey Pines cliffs, one of the largest clothing-optional beaches in the United States. reached by a steep trail from the gliderport, with good surf all year",
    img: "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/80/Overlooking_the_steep_Torrey_Sandstone_cliffs_of_Torrey_Pines_State_Natural_Resever_and_Black%27s_Beach_below.jpg/1280px-Overlooking_the_steep_Torrey_Sandstone_cliffs_of_Torrey_Pines_State_Natural_Resever_and_Black%27s_Beach_below.jpg",
    alt: "Torrey Pines sandstone cliffs above Black's Beach", credit: "© Stch2022, CC0",
    src: "https://commons.wikimedia.org/wiki/File:Overlooking_the_steep_Torrey_Sandstone_cliffs_of_Torrey_Pines_State_Natural_Resever_and_Black%27s_Beach_below.jpg" },
  { key: "maspalomas", lat: 27.74, lon: -15.57, slug: "maspalomas-dunes-san-bartolome-de-tirajana", name: "Maspalomas Dunes, Gran Canaria", short: "Maspalomas",
    text: "a Sahara-like sea of dunes on Gran Canaria's south coast, with a famous clothing-optional stretch of beach and a big, friendly gay naturist scene. warm and sunny all winter",
    img: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cb/Dunas_de_Maspalomas%2C_Gran_Canaria.jpg/1280px-Dunas_de_Maspalomas%2C_Gran_Canaria.jpg", alt: "Rippled sand dunes at Maspalomas under a blue sky",
    credit: "© Marcela Střelcová, CC BY-SA 4.0", src: "https://commons.wikimedia.org/wiki/File:Dunas_de_Maspalomas,_Gran_Canaria.jpg" },
  { key: "agde", lat: 43.292, lon: 3.523, slug: "beach-near-le-cap-d-agde-2", name: "Cap d'Agde Naturist Beach", short: "Cap d'Agde",
    text: "the beach of the world's biggest naturist village on France's Mediterranean coast, where up to 40,000 people a day go clothes-free in summer, at the beach, in the shops and in the cafés",
    img: "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f5/Village_Naturiste_Cap_d%27Agde-3.JPG/1280px-Village_Naturiste_Cap_d%27Agde-3.JPG", alt: "The long sandy naturist beach at Cap d'Agde",
    credit: "© Martin Lindner, CC BY-SA 3.0", src: "https://commons.wikimedia.org/wiki/File:Village_Naturiste_Cap_d%27Agde-3.JPG" },
];

const shuffle = <T,>(a: T[]) => a.map((x) => [Math.random(), x] as const).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
const DAY = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("en-GB", { weekday: "long" });
const weekNo = () => Math.floor((Date.now() / 86400000 + 3) / 7);

function SunnyDay({ t }: { t: Treat }) {
  const [best, setBest] = useState<{ date: string; sun: number; max: number } | null>(null);
  useEffect(() => { setBest(null); api<{ best: { date: string; sun: number; max: number } }>(`/sunny-week?lat=${t.lat}&lon=${t.lon}`).then((r) => setBest(r.best)).catch(() => {}); }, [t]);
  if (!best) return null;
  return (
    <p data-testid="treat-sunny-day" className="flex items-center gap-2 rounded-xl bg-[#FDBA74]/10 px-3 py-2 text-sm text-[#FDE7C8]">
      <Sun className="h-4 w-4 shrink-0 text-[#FDBA74]" />
      <span>best sunny day this week: <b>{DAY(best.date)}</b> · {Math.round(best.max)}° · {best.sun}h of sun</span>
    </p>
  );
}

export function SkinnyDips({ auto = false }: { auto?: boolean }) {
  const [on, setOn] = useState(auto);
  const [all, setAll] = useState<Pic[] | null>(null);
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  useEffect(() => { if (on) api<{ photos: Pic[] }>("/skinny-dips").then((r) => setAll(shuffle(r.photos))).catch(() => setAll([])); }, [on]);
  const pics = all && all.slice(page * 8, page * 8 + 8);
  const next = () => { if (!all) return; setOpen(null); if ((page + 1) * 8 >= all.length) { setAll(shuffle(all)); setPage(0); } else setPage(page + 1); };
  if (!on) return (
    <button type="button" data-testid="studland-skinny-show" onClick={() => setOn(true)}
      className="mt-1 w-full rounded-2xl border border-[#FDBA74]/40 px-4 py-3 text-left font-mono text-[11px] text-[#FDBA74] transition-colors hover:bg-[#FDBA74]/10">
      show skinny-dipping photos · contains nudity, 18+ only
    </button>
  );
  if (!all || !pics) return <p className="mt-1 font-mono text-[10px] text-[#8BA2B9]">finding skinny-dippers…</p>;
  if (!pics.length) return <p data-testid="studland-skinny-empty" className="mt-1 font-mono text-[10px] text-[#8BA2B9]">no skinny-dipping photos checked yet · try again later</p>;
  return (
    <div data-testid="studland-skinny">
      <div className="flex items-center justify-between gap-3">
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#FDBA74]">skinny-dipping</p>
        {all.length > 8 && <button type="button" data-testid="skinny-shuffle" onClick={next}
          className="flex items-center gap-1 rounded-full border border-[#FDBA74]/40 px-3 py-1 font-mono text-[10px] text-[#FDBA74] transition-colors hover:bg-[#FDBA74]/10">
          <Shuffle className="h-3 w-3" /> shuffle · next 8
        </button>}
      </div>
      <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto">
        {pics.map((p, i) => (
          <button key={p.url} type="button" data-testid={`studland-skinny-${i}`} onClick={() => setOpen(i)} aria-label={`Open ${p.title} full screen`} className="block w-40 shrink-0 text-left">
            <img src={p.url} alt={p.title} loading="lazy" className="h-28 w-40 rounded-lg object-cover" />
            <span className="mt-0.5 block truncate font-mono text-[9px] text-[#8BA2B9]">{picCredit(p)}</span>
          </button>))}
      </div>
      {open !== null && <PhotoViewer pics={pics} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />}
      <p className="mt-1 text-[9px] text-[#577390]">freely licensed photos from Wikimedia Commons, checked to show adults only, nothing sexual</p>
    </div>
  );
}

export function StudlandTreat() {
  const { pathname } = useLocation();
  const [t, weekly] = useMemo(() => {
    const here = (x: Treat) => pathname.includes(x.slug) || (x.key === "studland" && pathname.includes("studland"));
    const w = TREATS[weekNo() % TREATS.length];
    if (!here(w)) return [w, true] as const;
    const others = TREATS.filter((x) => !here(x));
    return [others[Math.floor(Math.random() * others.length)], false] as const;
  }, [pathname]);
  return (
    <div className="mx-auto mt-10 max-w-6xl space-y-4">
      <section data-testid="studland-treat" data-treat={t.key} className="overflow-hidden rounded-3xl border border-[#FDBA74]/25 bg-[#0B1724] md:grid md:grid-cols-[1.3fr_1fr]">
        <Link to={`/beach/${t.slug}`} data-testid="studland-treat-photo" className="group block overflow-hidden">
          <img src={t.img} alt={t.alt} loading="lazy" className="aspect-[4/3] h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
        </Link>
        <div className="flex flex-col justify-center gap-3 p-6 sm:p-8">
          <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-[#FDBA74]">you scrolled all the way down · {weekly ? "treat of the week" : "here's a treat"}</p>
          <h2 className="font-display text-2xl font-bold text-[#F0F9FF] sm:text-3xl">
            <Link to={`/beach/${t.slug}`} data-testid="studland-treat-name" className="underline decoration-[#FDBA74]/40 decoration-2 underline-offset-4 transition-colors hover:text-[#FDBA74] hover:decoration-[#FDBA74]">{t.name}</Link>
          </h2>
          <p className="text-sm leading-relaxed text-[#C9DCEC]">{t.text}</p>
          <SunnyDay t={t} />
          <Link to={`/beach/${t.slug}`} data-testid="studland-treat-link" className="w-fit rounded-full bg-[#FDBA74] px-4 py-2 font-mono text-[11px] font-semibold text-[#070F18] transition-transform hover:scale-105">tides and weather at {t.short} →</Link>
          <a href={t.src} target="_blank" rel="noreferrer" data-testid="studland-treat-credit" className="font-mono text-[9px] text-[#577390] hover:text-[#8BA2B9]">{t.credit} · via Wikimedia Commons</a>
        </div>
      </section>
      {nudeMode() && <SkinnyDips />}
    </div>
  );
}
