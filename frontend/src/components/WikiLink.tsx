import { useEffect, useState } from "react";
import { BookOpen } from "lucide-react";
import { api } from "../lib/api";

interface Wiki { title: string | null; kind?: string | null; url?: string | null; summary?: string | null }

export function WikiLink({ slug }: { slug: string }) {
  const [w, setW] = useState<Wiki | null>(null);
  useEffect(() => { setW(null); api<Wiki>(`/beach-pages/${slug}/wiki`).then(setW).catch(() => {}); }, [slug]);
  if (!w?.title || !w.url) return null;
  return (
    <a href={w.url} target="_blank" rel="noreferrer" data-testid="beach-wiki-link" title={w.summary || w.title}
      className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-[#1E3A57] bg-[#070F18]/60 px-3 py-1 font-mono text-[11px] text-[#C9DCEC] backdrop-blur-md transition-colors hover:border-[#F0F9FF] hover:text-white">
      <BookOpen size={12} /> Wikipedia{w.kind === "place" ? ` · about ${w.title}` : w.title ? ` · ${w.title}` : ""}
    </a>
  );
}
