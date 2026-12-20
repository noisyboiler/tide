import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { PartyPopper } from "lucide-react";
import { api, mediaUrl } from "../lib/api";

interface Lake { slug: string; name: string; label: string; what: string; photo: { url: string } | null }

function LakeRow({ l, i }: { l: Lake; i: number }) {
  const [photo, setPhoto] = useState<string | null>(l.photo?.url || null);
  useEffect(() => { if (!l.photo) api<{ photos: { url: string }[] }>(`/beach-pages/${l.slug}`).then((r) => setPhoto(r.photos?.[0]?.url || null)).catch(() => {}); }, [l]);
  return (
    <li>
      <Link to={`/beach/${l.slug}`} data-testid={`party-beach-${i}`} className="group flex items-start gap-3 rounded-xl p-1.5 transition-colors hover:bg-[#0B1724]">
        {photo ? <img src={mediaUrl(photo)} alt={l.name} loading="lazy" className="h-14 w-20 shrink-0 rounded-lg object-cover" /> : <span className="h-14 w-20 shrink-0 rounded-lg bg-gradient-to-b from-[#F472B6]/30 to-[#155E75]" />}
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold group-hover:text-[#F9A8D4]">{l.label}</span>
          <span className="block font-mono text-[10px] text-[#7DD3FC]">{l.name}</span>
          <span className="block text-[11px] leading-snug text-[#C9DCEC]">{l.what}</span>
        </span>
      </Link>
    </li>
  );
}

export function PartyBeaches({ className = "" }: { className?: string }) {
  const [items, setItems] = useState<Lake[]>([]);
  useEffect(() => { api<{ items: Lake[] }>("/party-beaches").then((r) => setItems(r.items || [])).catch(() => {}); }, []);
  if (!items.length) return null;
  return (
    <section data-testid="party-beaches" className={`${className} rounded-3xl border border-[#F472B6]/25 bg-[#070F18]/60 p-4 backdrop-blur-md`}>
      <h2 className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#F9A8D4]"><PartyPopper size={12} /> party beaches</h2>
      <p className="mt-1 text-xs text-[#8BA2B9]">beach clubs, full moon parties and nights out by the sea</p>
      <ul className="mt-3 grid gap-1 sm:grid-cols-2">{items.map((l, i) => <LakeRow key={l.slug} l={l} i={i} />)}</ul>
    </section>
  );
}
