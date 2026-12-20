import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen } from "lucide-react";
import { api } from "../lib/api";

interface Pick { slug?: string; name?: string; area?: string; story: { title: string; text: string; year: string | null; url: string } | null }

export function StoryOfTheDay({ className = "" }: { className?: string }) {
  const [p, setP] = useState<Pick | null>(null);
  useEffect(() => { api<Pick>("/story-of-the-day").then(setP).catch(() => {}); }, []);
  if (!p?.story || !p.slug) return null;
  return (
    <section data-testid="story-of-the-day" className={`${className} rounded-3xl border border-[#C8B48A]/30 bg-[#070F18]/60 p-4 backdrop-blur-md`}>
      <h2 className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#E7D3A6]"><BookOpen size={12} /> beach story of the day</h2>
      <div className="mt-2 flex gap-4">
        {p.story.year && <span className="font-display text-3xl font-bold leading-none text-[#E7D3A6]">{p.story.year}</span>}
        <div className="min-w-0">
          <p className="font-display text-lg font-semibold leading-snug">{p.story.title}</p>
          <p className="mt-1 text-sm text-[#C9DCEC]">{p.story.text}</p>
          <p className="mt-2 flex flex-wrap gap-x-4 font-mono text-[11px]">
            <Link to={`/beach/${p.slug}`} data-testid="story-of-the-day-beach" className="text-[#7DD3FC] hover:underline">{p.name}{p.area ? ` · ${p.area.split(",").slice(-1)[0].trim()}` : ""} →</Link>
            <a href={p.story.url} target="_blank" rel="noreferrer" data-testid="story-of-the-day-source" className="text-[#8BA2B9] hover:text-white">source</a>
            <Link to="/stories" data-testid="story-archive-link" className="text-[#E7D3A6] hover:underline">past stories</Link>
          </p>
        </div>
      </div>
    </section>
  );
}
