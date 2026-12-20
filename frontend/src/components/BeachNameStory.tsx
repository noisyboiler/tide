import { useEffect, useState } from "react";
import { api } from "../lib/api";

interface Line { status: "ready" | "searching"; story?: string | null; url?: string | null }

export function BeachNameStory({ slug }: { slug: string }) {
  const [l, setL] = useState<Line | null>(null);
  useEffect(() => {
    let tries = 0, stop = false, t: ReturnType<typeof setTimeout>;
    const load = () => api<Line>(`/beach-pages/${slug}/story-line`).then((r) => {
      if (stop) return;
      setL(r);
      if (r.status === "searching" && ++tries < 5) t = setTimeout(load, 9000);
    }).catch(() => {});
    setL(null); load();
    return () => { stop = true; clearTimeout(t); };
  }, [slug]);
  if (!l?.story) return null;
  return (
    <p data-testid="beach-name-story" className="mt-2 max-w-2xl text-sm text-[#E0F2FE] [text-shadow:0_1px_8px_rgba(2,6,23,0.8)]">
      <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#FCD34D]">the story · </span>{l.story}
      {l.url && <a href={l.url} target="_blank" rel="noreferrer" data-testid="beach-name-story-source" className="ml-1.5 font-mono text-[10px] text-[#7DD3FC] hover:underline">source</a>}
    </p>
  );
}
