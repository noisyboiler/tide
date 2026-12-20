import { useEffect, useState } from "react";
import { ExternalLink, Facebook, Instagram, LifeBuoy, Newspaper } from "lucide-react";
import { api } from "../lib/api";

interface Social { facebook?: string; instagram?: string; club?: string; club_name?: string; label: string }
interface News { items: { title: string; url: string; source: string; date: string | null }[]; error?: string }

export function BeachSocial({ slug }: { slug: string }) {
  const [s, setS] = useState<Social | null>(null);
  useEffect(() => {
    let tries = 0, stop = false, t: ReturnType<typeof setTimeout>;
    const load = () => api<Social & { status?: string }>(`/beach-pages/${slug}/social`).then((r) => {
      if (stop) return;
      setS(r);
      if (r.status === "searching" && ++tries < 5) t = setTimeout(load, 10000);
    }).catch(() => {});
    setS(null); load();
    return () => { stop = true; clearTimeout(t); };
  }, [slug]);
  if (!s || (!s.facebook && !s.instagram && !s.club)) return null;
  const pill = "flex items-center gap-2 rounded-full border border-[#1E3A57] bg-[#0B1724]/80 px-4 py-2 text-sm transition-colors hover:border-[#38BDF8]";
  return (
    <section data-testid="beach-social" className="mt-10">
      <h2 className="font-display text-lg font-semibold">{s.facebook || s.instagram ? `follow ${s.label}` : `lifeguards at ${s.label}`}</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        {s.facebook && <a href={s.facebook} target="_blank" rel="noreferrer" data-testid="beach-social-facebook" className={pill}><Facebook size={15} className="text-[#60A5FA]" /> Facebook</a>}
        {s.club && <a href={s.club} target="_blank" rel="noreferrer" data-testid="beach-social-club" className={pill}><LifeBuoy size={15} className="text-[#FF6B6B]" /> {s.club_name || "lifeguard club"}</a>}
        {s.instagram && <a href={s.instagram} target="_blank" rel="noreferrer" data-testid="beach-social-instagram" className={pill}><Instagram size={15} className="text-[#F472B6]" /> Instagram</a>}
      </div>
    </section>
  );
}

export function BeachNews({ slug, name }: { slug: string; name: string }) {
  const [n, setN] = useState<News | null>(null);
  useEffect(() => { setN(null); api<News>(`/beach-pages/${slug}/news`).then(setN).catch(() => setN({ items: [], error: "news is out of reach right now" })); }, [slug]);
  if (n && !n.items.length && !n.error) return null;
  return (
    <section data-testid="beach-news" className="mt-10 rounded-3xl border border-[#1E3A57] bg-[#0B1724]/80 p-5">
      <h2 className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em] text-[#7DD3FC]"><Newspaper size={13} /> {name} in the news</h2>
      {n === null ? <p className="mt-3 text-sm text-[#8BA2B9]">finding headlines…</p>
        : n.error ? <p data-testid="beach-news-error" className="mt-3 text-sm text-[#8BA2B9]">{n.error}</p>
        : <ul className="mt-3 divide-y divide-[#1E3A57]/60">
          {n.items.map((x, i) => (
            <li key={x.url}>
              <a href={x.url} target="_blank" rel="noreferrer" data-testid={`beach-news-${i}`} className="group flex items-start gap-3 py-2.5">
                <span className="w-16 shrink-0 whitespace-nowrap font-mono text-[10px] text-[#577390]">{x.date ? new Date(x.date).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "2-digit" }) : ""}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-[#F0F9FF] group-hover:text-[#7DD3FC]">{x.title}</span>
                  <span className="flex items-center gap-1 font-mono text-[10px] text-[#8BA2B9]">{x.source} <ExternalLink size={10} /></span>
                </span>
              </a>
            </li>
          ))}
        </ul>}
      <p className="mt-2 text-[9px] text-[#577390]">headlines from Google News that mention this beach</p>
    </section>
  );
}
