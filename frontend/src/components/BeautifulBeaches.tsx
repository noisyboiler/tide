import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Heart, Sparkles } from "lucide-react";
import { api, mediaUrl } from "../lib/api";
import { deviceId } from "../lib/device";

const BEST: [string, string, string][] = [
  ["anse-source-d-argent-l-union", "Anse Source d'Argent", "La Digue, Seychelles"],
  ["whitehaven-beach-queensland", "Whitehaven Beach", "Whitsundays, Australia"],
  ["praia-do-sancho-fernando-de-noronha", "Baía do Sancho", "Fernando de Noronha, Brazil"],
  ["navagio-beach-elaties-municipal-unit", "Navagio", "Zakynthos, Greece"],
  ["rabbit-beach-lampedusa-e-linosa", "Rabbit Beach", "Lampedusa, Italy"],
  ["elafonisi-beach-greece", "Elafonisi", "Crete, Greece"],
  ["praia-da-marinha-lagoa", "Praia da Marinha", "Algarve, Portugal"],
  ["railay-beach-ao-nang", "Railay Beach", "Krabi, Thailand"],
  ["matira-beach-anau", "Matira Beach", "Bora Bora, French Polynesia"],
  ["lucky-bay-beach-esperance", "Lucky Bay", "Esperance, Australia"],
];

interface Votes { counts: Record<string, number>; mine: string | null; extra?: { slug: string; name: string; area: string }[] }

function Pick({ slug, name, where, i, votes, mine, onVote }: { slug: string; name: string; where: string; i: number; votes: number; mine: boolean; onVote: () => void }) {
  const [photo, setPhoto] = useState<string | null>(null);
  useEffect(() => { api<{ photos: { url: string }[] }>(`/beach-pages/${slug}`).then((r) => setPhoto(r.photos?.[0]?.url || null)).catch(() => {}); }, [slug]);
  return (
    <li className="relative">
      <Link to={`/beach/${slug}`} data-testid={`beautiful-beach-${i}`} className="group relative block aspect-[4/3] overflow-hidden rounded-2xl bg-gradient-to-b from-[#0E3A5C] to-[#155E75]">
        {photo && <img src={mediaUrl(photo)} alt={`${name}, ${where}`} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />}
        <span className="absolute inset-0 bg-gradient-to-t from-[#070F18]/90 via-transparent to-transparent" />
        <span className="absolute inset-x-0 bottom-0 p-2.5">
          <span className="block text-xs font-semibold leading-tight group-hover:text-[#A7F3D0] sm:text-sm">{votes > 0 && <span className="mr-1 text-[#FCD34D]">#{i + 1}</span>}{name}</span>
          <span className="block truncate font-mono text-[10px] text-[#C9DCEC]">{where}</span>
        </span>
      </Link>
      <button data-testid={`beautiful-vote-${i}`} onClick={onVote} aria-pressed={mine} aria-label={`vote for ${name}`}
        className={`absolute right-2 top-2 flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] backdrop-blur-md transition-colors ${mine ? "bg-[#FF6B6B] text-white" : "bg-[#070F18]/70 text-[#F0F9FF] hover:bg-[#FF6B6B]/80"}`}>
        <Heart size={11} fill={mine ? "currentColor" : "none"} /> {votes}
      </button>
    </li>
  );
}

export function BeautifulBeaches({ className = "" }: { className?: string }) {
  const [v, setV] = useState<Votes>({ counts: {}, mine: null, extra: [] });
  useEffect(() => { api<Votes>(`/beautiful-votes?device=${deviceId()}`).then(setV).catch(() => {}); }, []);
  const vote = (slug: string) => api<Votes>("/beautiful-votes", { method: "POST", json: { slug, device: deviceId() } }).then(setV).catch(() => {});
  const nominated: [string, string, string][] = (v.extra || []).map((b) => [b.slug, b.name, b.area.split(",").slice(-2).map((x) => x.trim()).join(", ")]);
  const ranked = [...BEST, ...nominated].sort((a, b) => (v.counts[b[0]] || 0) - (v.counts[a[0]] || 0));
  const total = Object.values(v.counts).reduce((a, b) => a + b, 0);
  return (
    <section data-testid="beautiful-beaches" className={`${className} rounded-3xl border border-[#34D399]/25 bg-[#070F18]/60 p-4 backdrop-blur-md`}>
      <h2 className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#6EE7B7]"><Sparkles size={12} /> most beautiful beaches in the world</h2>
      <p className="mt-1 text-xs text-[#8BA2B9]">beaches that top travellers' lists again and again. tap the heart to vote, or nominate any beach from its page{total ? ` · ${total} ${total === 1 ? "vote" : "votes"} so far` : ""}</p>
      <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">{ranked.map(([slug, name, where], i) => <Pick key={slug} slug={slug} name={name} where={where} i={i} votes={v.counts[slug] || 0} mine={v.mine === slug} onVote={() => vote(slug)} />)}</ul>
    </section>
  );
}
