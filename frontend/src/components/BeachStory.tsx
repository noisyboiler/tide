import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { api } from "../lib/api";

interface Wiki { title: string | null; kind?: string | null; url?: string | null; summary?: string | null }
interface Fact { fact: string | null; source?: string | null }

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

export function BeachFact({ slug }: { slug: string }) {
  const [f, setF] = useState<Fact | null>(null);
  useEffect(() => { setF(null); api<Fact>(`/beach-pages/${slug}/fact`).then(setF).catch(() => {}); }, [slug]);
  if (!f?.fact) return null;
  return (
    <p data-testid="beach-fact" className="mt-3 flex max-w-2xl items-start gap-2 rounded-2xl border border-[#FCD34D]/30 bg-[#070F18]/60 px-3 py-2 text-sm text-[#F0F9FF] backdrop-blur-md">
      <Sparkles size={14} className="mt-0.5 shrink-0 text-[#FCD34D]" />
      <span><span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#FCD34D]">did you know? </span>{f.fact}
        {f.source && <a href={f.source} target="_blank" rel="noreferrer" data-testid="beach-fact-source" className="ml-1 font-mono text-[10px] text-[#8BA2B9] hover:text-white">source</a>}</span>
    </p>
  );
}
