import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { api } from "../lib/api";

interface Wiki { title: string | null; kind?: string | null; url?: string | null; summary?: string | null }
interface Fact { fact: string | null; facts?: string[]; source?: string | null; title?: string }

interface Summary { text: string | null; title?: string; kind?: string | null; url?: string }

export function BeachSummary({ slug, name }: { slug: string; name: string }) {
  const [w, setW] = useState<Summary | null>(null);
  const [full, setFull] = useState(false);
  useEffect(() => { setW(null); setFull(false); api<Summary>(`/beach-pages/${slug}/summary`).then(setW).catch(() => {}); }, [slug]);
  if (!w?.text) return null;
  return (
    <div data-testid="beach-summary" className="mt-3 max-w-2xl rounded-2xl border border-white/10 bg-[#070F18]/55 px-4 py-3 backdrop-blur-md">
      <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#7DD3FC]">{w.kind === "place" && w.title ? `about ${w.title}` : `about ${name}`}</p>
      <p data-testid="beach-summary-text" onClick={() => setFull(!full)} className={`mt-1 cursor-pointer text-sm leading-relaxed text-[#E0F2FE] ${full ? "" : "line-clamp-3"}`}>{w.text}</p>
      {w.url && <p className="mt-1 text-[10px] text-[#8BA2B9]">AI summary of the <a data-testid="beach-summary-source" href={w.url} target="_blank" rel="noreferrer" className="underline-offset-2 hover:text-white hover:underline">Wikipedia article</a> (CC BY-SA 4.0)</p>}
      {w.kind === "map" && <p data-testid="beach-summary-source" className="mt-1 text-[10px] text-[#8BA2B9]">AI summary written from map data (© OpenStreetMap contributors) and nearby Wikipedia places</p>}
    </div>
  );
}

export function BeachFunFacts({ slug, name }: { slug: string; name: string }) {
  const [f, setF] = useState<Fact | null>(null);
  useEffect(() => { setF(null); api<Fact>(`/beach-pages/${slug}/fact`).then(setF).catch(() => {}); }, [slug]);
  const facts = f?.facts?.length ? f.facts : f?.fact ? [f.fact] : [];
  if (!facts.length) return null;
  return (
    <section data-testid="beach-fun-facts" className="mt-10 rounded-3xl border border-[#FCD34D]/25 bg-[#0B1724]/80 p-5">
      <h2 className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em] text-[#FCD34D]"><Sparkles size={13} /> fun facts about {f?.title && f.title !== name ? f.title : name}</h2>
      <ol className="mt-4 space-y-3">
        {facts.map((t, i) => (
          <li key={i} data-testid={`beach-fun-fact-${i}`} className="flex gap-3 text-sm text-[#E0F2FE]">
            <span className="font-display text-lg font-bold leading-5 text-[#FCD34D]/80">{i + 1}</span><span>{t}</span>
          </li>
        ))}
      </ol>
      {f?.source && <p className="mt-4 text-[10px] text-[#577390]">picked from the <a href={f.source} target="_blank" rel="noreferrer" data-testid="beach-fun-facts-source" className="underline-offset-2 hover:text-white hover:underline">Wikipedia article</a> and checked against its text</p>}
    </section>
  );
}
