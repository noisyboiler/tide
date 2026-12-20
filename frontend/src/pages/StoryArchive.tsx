import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, BookOpen } from "lucide-react";
import { api } from "../lib/api";

interface Day { date: string; slug: string; name: string; area: string; story: { title: string; text: string; year: string | null; url: string } }

export default function StoryArchive() {
  const [items, setItems] = useState<Day[] | null>(null);
  useEffect(() => { document.title = "Beach stories of the day · Tide"; api<{ items: Day[] }>("/story-archive").then((r) => setItems(r.items)).catch(() => setItems([])); }, []);
  return (
    <div data-testid="story-archive-page" className="min-h-screen bg-[#050B13] px-5 py-8 text-[#F0F9FF] sm:px-10">
      <div className="mx-auto max-w-3xl">
        <Link to="/" data-testid="story-archive-back" className="inline-flex items-center gap-2 font-mono text-xs text-[#7DD3FC] hover:text-white"><ArrowLeft size={14} /> Tide</Link>
        <h1 className="mt-8 flex items-center gap-3 font-display text-4xl font-bold sm:text-5xl"><BookOpen className="text-[#E7D3A6]" /> Beach stories</h1>
        <p className="mt-2 text-sm text-[#8BA2B9]">every beach story of the day, newest first. each one is sourced and linked to its beach</p>
        {items === null ? <p className="mt-10 text-sm text-[#8BA2B9]">opening the archive…</p>
          : !items.length ? <p className="mt-10 text-sm text-[#8BA2B9]">no stories yet</p>
          : <ol className="mt-8 space-y-4">
            {items.map((d) => (
              <li key={d.date} data-testid={`story-archive-${d.date}`} className="rounded-3xl border border-[#C8B48A]/25 bg-[#0B1724]/80 p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#577390]">{new Date(d.date).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
                <div className="mt-2 flex gap-4">
                  {d.story.year && <span className="font-display text-2xl font-bold text-[#E7D3A6]">{d.story.year}</span>}
                  <div className="min-w-0">
                    <p className="font-display text-lg font-semibold">{d.story.title}</p>
                    <p className="mt-1 text-sm text-[#C9DCEC]">{d.story.text}</p>
                    <p className="mt-2 flex flex-wrap gap-x-4 font-mono text-[11px]">
                      <Link to={`/beach/${d.slug}`} className="text-[#7DD3FC] hover:underline">{d.name} →</Link>
                      <a href={d.story.url} target="_blank" rel="noreferrer" className="text-[#8BA2B9] hover:text-white">source</a>
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ol>}
      </div>
    </div>
  );
}
