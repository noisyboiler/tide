import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { api } from "../lib/api";
import { PhotoViewer, picCredit } from "./PhotoViewer";

interface Treat { key: string; slug: string; name: string; text: string; img: string; alt: string; credit: string; src: string }
interface Pic { url: string; title: string; artist: string | null; license: string | null; page: string | null }

const TREATS: Treat[] = [
  { key: "studland", slug: "knoll-beach-studland", name: "Studland Naturist Beach",
    text: "a long clothing-optional stretch of soft sand on the National Trust's Studland Bay in Dorset, one of Britain's best-known naturist beaches. dunes behind, shallow water in front, and views to Old Harry Rocks",
    img: "https://upload.wikimedia.org/wikipedia/commons/4/4d/Nudist_Beach_Warning%2C_Studland_-_geograph.org.uk_-_415106.jpg", alt: "Sign on Studland beach: naturists area starts 900 metres from this point",
    credit: "© Robin Lucas, CC BY-SA 2.0", src: "https://commons.wikimedia.org/wiki/File:Nudist_Beach_Warning,_Studland_-_geograph.org.uk_-_415106.jpg" },
  { key: "brighton", slug: "beach-near-brighton", name: "Brighton Naturist Beach",
    text: "Britain's first official naturist beach, opened in 1980 on the shingle east of Brighton Palace Pier. a short walk from the city, with the Regency terraces right behind you",
    img: "https://upload.wikimedia.org/wikipedia/commons/e/ec/Naturist_Beach_-_geograph.org.uk_-_1117450.jpg", alt: "Sign on Brighton beach marking the boundary of the naturist beach",
    credit: "© Simon Carey, CC BY-SA 2.0", src: "https://commons.wikimedia.org/wiki/File:Naturist_Beach_-_geograph.org.uk_-_1117450.jpg" },
  { key: "wreck", slug: "wreck-beach-metro-vancouver", name: "Wreck Beach, Vancouver",
    text: "North America's largest clothing-optional beach, reached by 473 steps down through the forest below the University of British Columbia. famous for its relaxed crowd and its sunsets",
    img: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cc/Sunset_at_Wreck_Beach.jpg/1280px-Sunset_at_Wreck_Beach.jpg", alt: "Sunset over the sea at Wreck Beach",
    credit: "© Iateabottle, CC BY 4.0", src: "https://commons.wikimedia.org/wiki/File:Sunset_at_Wreck_Beach.jpg" },
];

function SkinnyDips() {
  const [on, setOn] = useState(false);
  const [pics, setPics] = useState<Pic[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  useEffect(() => { if (on) api<{ photos: Pic[] }>("/skinny-dips").then((r) => setPics(r.photos.slice(0, 8))).catch(() => setPics([])); }, [on]);
  if (!on) return (
    <button type="button" data-testid="studland-skinny-show" onClick={() => setOn(true)}
      className="mt-1 w-full rounded-2xl border border-[#FDBA74]/40 px-4 py-3 text-left font-mono text-[11px] text-[#FDBA74] transition-colors hover:bg-[#FDBA74]/10">
      show skinny-dipping photos · contains nudity, 18+ only
    </button>
  );
  if (pics === null) return <p className="mt-1 font-mono text-[10px] text-[#8BA2B9]">finding skinny-dippers…</p>;
  if (!pics.length) return <p data-testid="studland-skinny-empty" className="mt-1 font-mono text-[10px] text-[#8BA2B9]">no skinny-dipping photos checked yet · try again later</p>;
  return (
    <div data-testid="studland-skinny">
      <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#FDBA74]">skinny-dipping</p>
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
  const t = useMemo(() => {
    if (!pathname.includes("studland")) return TREATS[0];
    const others = TREATS.filter((x) => !pathname.includes(x.slug) && x.key !== "studland");
    return others[Math.floor(Math.random() * others.length)];
  }, [pathname]);
  return (
    <div className="mx-auto mt-10 max-w-6xl space-y-4">
      <section data-testid="studland-treat" data-treat={t.key} className="overflow-hidden rounded-3xl border border-[#FDBA74]/25 bg-[#0B1724] md:grid md:grid-cols-[1.3fr_1fr]">
        <Link to={`/beach/${t.slug}`} data-testid="studland-treat-photo" className="group block overflow-hidden">
          <img src={t.img} alt={t.alt} loading="lazy" className="aspect-[4/3] h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
        </Link>
        <div className="flex flex-col justify-center gap-3 p-6 sm:p-8">
          <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-[#FDBA74]">you scrolled all the way down · here's a treat</p>
          <h2 className="font-display text-2xl font-bold text-[#F0F9FF] sm:text-3xl">{t.name}</h2>
          <p className="text-sm leading-relaxed text-[#C9DCEC]">{t.text}</p>
          <Link to={`/beach/${t.slug}`} data-testid="studland-treat-link" className="w-fit rounded-full bg-[#FDBA74] px-4 py-2 font-mono text-[11px] font-semibold text-[#070F18] transition-transform hover:scale-105">tides and weather at {t.name.split(" ")[0].replace(",", "")} →</Link>
          <a href={t.src} target="_blank" rel="noreferrer" data-testid="studland-treat-credit" className="font-mono text-[9px] text-[#577390] hover:text-[#8BA2B9]">{t.credit} · via Wikimedia Commons</a>
        </div>
      </section>
      <SkinnyDips />
    </div>
  );
}
