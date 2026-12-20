import { useEffect, useState } from "react";
import { Landmark } from "lucide-react";
import { api } from "../lib/api";

interface History { text: string[] | null; title?: string; url?: string; error?: string }

export function BeachHistory({ slug, name }: { slug: string; name: string }) {
  const [h, setH] = useState<History | null>(null);
  const [more, setMore] = useState(false);
  useEffect(() => { setH(null); setMore(false); api<History>(`/beach-pages/${slug}/history`).then(setH).catch(() => {}); }, [slug]);
  if (!h?.text?.length) return null;
  const shown = more ? h.text : h.text.slice(0, 1);
  return (
    <section data-testid="beach-history" className="mt-10 rounded-3xl border border-[#C8B48A]/30 bg-[#0B1724]/80 p-5">
      <h2 className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em] text-[#E7D3A6]"><Landmark size={13} /> history of {h.title && h.title !== name ? h.title : name}</h2>
      <div className="mt-3 max-w-3xl space-y-3 text-sm leading-relaxed text-[#E0F2FE]">
        {shown.map((p, i) => <p key={i} data-testid={`beach-history-${i}`}>{p}</p>)}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-4 font-mono text-[11px]">
        {h.text.length > 1 && <button data-testid="beach-history-more" onClick={() => setMore((v) => !v)} className="text-[#E7D3A6] hover:text-white">{more ? "show less" : "read more"}</button>}
        {h.url && <a href={h.url} target="_blank" rel="noreferrer" data-testid="beach-history-source" className="text-[#7DD3FC] hover:underline">from Wikipedia</a>}
      </div>
    </section>
  );
}
