import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { api } from "../lib/api";

interface Wiki { title: string | null; kind?: string | null; url?: string | null; summary?: string | null }
interface Fact { fact: string | null; facts?: string[]; source?: string | null; title?: string }

export function BeachSummary({ slug }: { slug: string }) {
  const [w, setW] = useState<Wiki | null>(null);
  useEffect(() => { setW(null); api<Wiki>(`/beach-pages/${slug}/wiki`).then(setW).catch(() => {}); }, [slug]);
  if (!w?.summary) return null;
  return (
    <p data-testid="beach-story" className="mt-2 line-clamp-2 max-w-2xl text-sm text-[#C9DCEC] [text-shadow:0_1px_8px_rgba(2,6,23,0.8)]" title={w.summary}>
      {w.kind === "place" && <span className="text-[#8BA2B9]">{w.title}: </span>}{w.summary}
    </p>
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
