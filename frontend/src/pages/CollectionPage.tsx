import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Accessibility, ArrowLeft, ArrowRight, Dog, Gem, Snowflake, Sun, TreePalm, Video, Waves } from "lucide-react";
import { Cam, WebcamViewer } from "../components/BeachWebcams";
import { api, mediaUrl } from "../lib/api";
import { usePageMeta } from "../lib/seo";
import { Logo } from "../components/Logo";

interface Item { slug: string; name: string; area: string; photo?: string | null; wave?: number; temp?: number | null; period?: number | null; cam?: { id: number; title: string } | null; note?: string }
interface Collection { key: string; title: string; blurb: string; items: Item[]; cams?: Cam[] }

export const COLLECTION_STYLE: Record<string, { icon: typeof Waves; colour: string }> = {
  surf: { icon: Waves, colour: "#38BDF8" },
  family: { icon: TreePalm, colour: "#34D399" },
  coves: { icon: Gem, colour: "#FBBF24" },
  baltic: { icon: Sun, colour: "#FDE68A" },
  accessible: { icon: Accessibility, colour: "#C4B5FD" },
  dogs: { icon: Dog, colour: "#FDBA74" },
  polar: { icon: Snowflake, colour: "#A5F3FC" },
};
const LABEL: Record<string, string> = { surf: "surf today", family: "calm for families", coves: "hidden coves", baltic: "Baltic summer", accessible: "accessible beaches", dogs: "dog-friendly beaches", polar: "ice and penguins" };

function Card({ b }: { b: Item }) {
  const [broken, setBroken] = useState(false);
  return (
    <Link to={`/beach/${b.slug}`} data-testid={`collection-item-${b.slug}`} className="group overflow-hidden rounded-2xl border border-[#1E3A57] bg-[#0B1724] transition-colors hover:border-[#38BDF8]">
      <div className="relative aspect-[4/3] overflow-hidden bg-[#102235]">
        {b.cam && <span data-testid={`collection-item-cam-${b.slug}`} title={b.cam.title} className="absolute left-2 top-2 z-10 flex items-center gap-1 rounded-full bg-[#070F18]/80 px-2 py-0.5 font-mono text-[9px] text-[#A5F3FC]"><Video size={10} /> live cam nearby</span>}
        {b.photo && !broken ? <img src={mediaUrl(b.photo)} alt={b.name} loading="lazy" onError={() => setBroken(true)} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
          : <div className="flex h-full items-center justify-center"><TreePalm size={28} className="text-[#1E3A57]" /></div>}
      </div>
      <div className="p-3">
        <p className="truncate font-display font-semibold group-hover:text-[#7DD3FC]">{b.name}</p>
        <p className="truncate text-[11px] text-[#8BA2B9]">{b.area}</p>
        {b.note && <p data-testid={`collection-item-note-${b.slug}`} className="mt-1.5 font-mono text-[10px] text-[#DDD6FE]">{b.note}</p>}
        {(b.wave != null || b.temp != null) && (
          <p className="mt-1.5 font-mono text-[10px] text-[#C9DCEC]">{[b.wave != null && `waves ${b.wave.toFixed(1)} m`, b.period && `${Math.round(b.period)} s`, b.temp != null && `sea ${Math.round(b.temp)}°C`].filter(Boolean).join(" · ")}</p>
        )}
      </div>
    </Link>
  );
}

function PolarCams({ cams }: { cams: Cam[] }) {
  const [open, setOpen] = useState<Cam | null>(null);
  return (
    <section data-testid="polar-cams" className="mt-8">
      <h2 className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em] text-[#A5F3FC]"><Video size={13} /> live from the ice</h2>
      <div className="mt-3 flex gap-3 overflow-x-auto pb-2">
        {cams.map((c) => (
          <button key={c.id} data-testid={`polar-cam-${c.id}`} onClick={() => setOpen(c)} className="group w-56 shrink-0 overflow-hidden rounded-2xl border border-[#1E3A57] bg-[#0B1724] text-left transition-colors hover:border-[#A5F3FC]">
            <img src={c.preview} alt={c.title} loading="lazy" className="aspect-video w-full object-cover transition-transform duration-500 group-hover:scale-105" />
            <p className="line-clamp-2 p-2 text-xs text-[#C9DCEC]">{c.title}</p>
          </button>
        ))}
      </div>
      <p className="font-mono text-[9px] text-[#577390]">webcams by <a href="https://www.windy.com/webcams" target="_blank" rel="noreferrer" className="underline">windy.com</a></p>
      {open && <WebcamViewer cam={open} onClose={() => setOpen(null)} />}
    </section>
  );
}

export default function CollectionPage() {
  const { key = "" } = useParams();
  const [c, setC] = useState<Collection | null | undefined>(undefined);
  useEffect(() => { setC(undefined); api<Collection>(`/collections/${key}`).then(setC).catch(() => setC(null)); }, [key]);
  usePageMeta(c ? `${c.title} · beach collections · Tide` : "Beach collections · Tide", c ? `${c.title}: ${c.blurb}. A hand-picked list of beaches on Tide with today's tide times, sea temperature, waves and photos.` : "Themed beach lists on Tide.", `/collections/${key}`);
  const st = COLLECTION_STYLE[key] ?? COLLECTION_STYLE.coves;
  const Icon = st.icon;
  return (
    <div data-testid="collection-page" className="min-h-screen bg-[#070F18] px-6 py-10 text-[#F0F9FF]">
      <div className="mx-auto max-w-5xl">
        <div className="flex items-center justify-between">
          <Link to="/" aria-label="Back to Tide"><Logo /></Link>
          <Link to="/beaches" data-testid="collection-back" className="flex items-center gap-1.5 font-mono text-xs text-[#C9DCEC] hover:text-white"><ArrowLeft size={13} /> all beaches</Link>
        </div>
        {c === null ? <p className="mt-16 text-[#8BA2B9]">that collection doesn't exist</p> : (
          <>
            <p className="mt-12 flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em]" style={{ color: st.colour }}><Icon size={13} /> beach collection</p>
            <h1 data-testid="collection-title" className="mt-2 font-display text-4xl font-bold tracking-tight sm:text-5xl">{c?.title ?? "…"}</h1>
            <p className="mt-3 max-w-2xl text-sm text-[#C9DCEC]">{c?.blurb}</p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Link to="/sunset-cams" data-testid="collection-switch-sunset" className="flex items-center gap-1 rounded-full border border-[#1E3A57] px-3 py-1.5 font-mono text-[11px] text-[#FDBA74] hover:border-[#FB923C]">sunset cams <ArrowRight size={11} /></Link>
              {Object.keys(COLLECTION_STYLE).filter((k) => k !== key).map((k) => (
                <Link key={k} to={`/collections/${k}`} data-testid={`collection-switch-${k}`} className="flex items-center gap-1 rounded-full border border-[#1E3A57] px-3 py-1.5 font-mono text-[11px] text-[#C9DCEC] hover:border-[#38BDF8]">
                  {LABEL[k]} <ArrowRight size={11} />
                </Link>
              ))}
            </div>
            {!!c?.cams?.length && <PolarCams cams={c.cams} />}
            {c === undefined ? <p className="mt-10 font-mono text-xs text-[#8BA2B9]">gathering beaches…</p>
              : c.items.length === 0 ? <p data-testid="collection-empty" className="mt-10 text-sm text-[#8BA2B9]">nothing fits this list right now, check back later today</p>
              : <div data-testid="collection-grid" className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">{c.items.map((b) => <Card key={b.slug} b={b} />)}</div>}
          </>
        )}
      </div>
    </div>
  );
}
