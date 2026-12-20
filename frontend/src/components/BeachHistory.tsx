import { useEffect, useState } from "react";
import { Landmark, Loader2 } from "lucide-react";
import { api } from "../lib/api";

interface History { text: string[] | null; title?: string; url?: string; error?: string }
interface Story { title: string; text: string; year: string | null; url: string }
interface Stories { status: "ready" | "searching"; items: Story[] }

function useStories(slug: string) {
  const [s, setS] = useState<Stories | null>(null);
  useEffect(() => {
    let tries = 0, stop = false, t: ReturnType<typeof setTimeout>;
    const load = () => api<Stories>(`/beach-pages/${slug}/stories`).then((r) => {
      if (stop) return;
      setS(r);
      if (r.status === "searching" && ++tries < 8) t = setTimeout(load, 10000);
    }).catch(() => setS({ status: "ready", items: [] }));
    setS(null); load();
    return () => { stop = true; clearTimeout(t); };
  }, [slug]);
  return s;
}

const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return "source"; } };

export function BeachHistory({ slug, name }: { slug: string; name: string }) {
  const [h, setH] = useState<History | null>(null);
  const [more, setMore] = useState(false);
  const stories = useStories(slug);
  useEffect(() => { setH(null); setMore(false); api<History>(`/beach-pages/${slug}/history`).then(setH).catch(() => setH({ text: null })); }, [slug]);
  const paras = h?.text || [];
  const items = stories?.items || [];
  const searching = stories?.status === "searching";
  if (!paras.length && !items.length && !searching) return null;
  return (
    <section data-testid="beach-history" className="mt-10 rounded-3xl border border-[#C8B48A]/30 bg-[#0B1724]/80 p-5">
      <h2 className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em] text-[#E7D3A6]"><Landmark size={13} /> stories and history of {name}</h2>
      {paras.length > 0 && <div className="mt-3 max-w-3xl space-y-3 text-sm leading-relaxed text-[#E0F2FE]">
        {(more ? paras : paras.slice(0, 1)).map((p, i) => <p key={i} data-testid={`beach-history-${i}`}>{p}</p>)}
        <div className="flex flex-wrap items-center gap-4 font-mono text-[11px]">
          {paras.length > 1 && <button data-testid="beach-history-more" onClick={() => setMore((v) => !v)} className="text-[#E7D3A6] hover:text-white">{more ? "show less" : "read more"}</button>}
          {h?.url && <a href={h.url} target="_blank" rel="noreferrer" data-testid="beach-history-source" className="text-[#7DD3FC] hover:underline">{h.title && h.title !== name ? `history of ${h.title} on Wikipedia` : "from Wikipedia"}</a>}
        </div>
      </div>}
      {items.length > 0 && <ul className="mt-4 grid gap-3 sm:grid-cols-3">
        {items.map((s, i) => (
          <li key={i} data-testid={`beach-story-item-${i}`} className="rounded-2xl border border-[#1E3A57] bg-[#070F18]/60 p-4">
            {s.year && <p className="font-display text-lg font-bold text-[#E7D3A6]">{s.year}</p>}
            <p className="text-sm font-semibold text-[#F0F9FF]">{s.title}</p>
            <p className="mt-1 text-xs leading-relaxed text-[#C9DCEC]">{s.text}</p>
            <a href={s.url} target="_blank" rel="noreferrer" data-testid={`beach-story-source-${i}`} className="mt-2 inline-block font-mono text-[10px] text-[#7DD3FC] hover:underline">{host(s.url)}</a>
          </li>
        ))}
      </ul>}
      {searching && !items.length && <p data-testid="beach-stories-searching" className="mt-3 flex items-center gap-2 text-xs text-[#8BA2B9]"><Loader2 size={12} className="animate-spin" /> looking for stories about {name}…</p>}
      {items.length > 0 && <p className="mt-2 text-[9px] text-[#577390]">stories found by AI web search and kept only when the linked page names this beach</p>}
    </section>
  );
}
