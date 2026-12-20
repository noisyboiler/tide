import { useEffect, useState } from "react";
import { LifeBuoy, Loader2 } from "lucide-react";
import { api } from "../lib/api";

interface Info { patrolled?: string | null; season?: string | null; hours?: string | null; notes?: string | null; provider?: string | null; url?: string | null }
interface Res { status: string; post: { m: number; hours?: string | null } | null; info: Info | null }

function Body({ d }: { d: Res }) {
  const i = d.info;
  if (d.status === "searching" && !i) return <p data-testid="lifeguard-searching" className="mt-2 flex items-center gap-2 font-mono text-[11px] text-[#8BA2B9]"><Loader2 size={12} className="animate-spin" /> checking lifeguard services…</p>;
  if (i?.patrolled === "yes" && (i.season || i.hours)) return (
    <div className="mt-2 space-y-1 text-sm">
      {i.season && <p data-testid="lifeguard-season"><span className="font-mono text-[11px] text-[#FCA5A5]">season</span> {i.season}</p>}
      {i.hours && <p data-testid="lifeguard-hours"><span className="font-mono text-[11px] text-[#FCA5A5]">hours</span> {i.hours}</p>}
      {i.notes && <p className="text-xs text-[#C9DCEC]">{i.notes}</p>}
    </div>
  );
  if (i?.patrolled === "no") return <p data-testid="lifeguard-none" className="mt-2 text-sm text-[#C9DCEC]">no lifeguards here as far as we can find{i.notes ? ` · ${i.notes}` : ""}. swim where you can be seen and never alone</p>;
  return <p data-testid="lifeguard-unknown" className="mt-2 text-sm text-[#C9DCEC]">we couldn't find published lifeguard dates for this beach{d.post ? ", but a lifeguard post is mapped nearby" : ""}. check signs on arrival</p>;
}

export function LifeguardSeason({ slug }: { slug: string }) {
  const [d, setD] = useState<Res | null>(null);
  useEffect(() => {
    let stop = false, tries = 0;
    const load = () => api<Res>(`/beach-pages/${slug}/lifeguards`).then((r) => {
      if (stop) return;
      setD(r);
      if (r.status === "searching" && tries++ < 15) setTimeout(load, 8000);
    }).catch(() => {});
    setD(null); load();
    return () => { stop = true; };
  }, [slug]);
  if (!d || (d.status === "failed" && !d.post)) return null;
  const src = d.info?.url;
  return (
    <section data-testid="lifeguard-season-card" className="mt-6 rounded-3xl border border-[#FCA5A5]/30 bg-[#0B1724]/80 p-5">
      <h2 className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em] text-[#FCA5A5]"><LifeBuoy size={13} /> lifeguards</h2>
      <Body d={d} />
      <p className="mt-2 font-mono text-[10px] text-[#8BA2B9]">
        {d.post ? `lifeguard post ${d.post.m} m from the beach${d.post.hours ? ` · ${d.post.hours}` : ""}` : ""}
        {d.post && (d.info?.provider || src) ? " · " : ""}
        {d.info?.provider && <span>{d.info.provider} </span>}
        {src && <a href={src} target="_blank" rel="noreferrer" data-testid="lifeguard-source" className="text-[#7DD3FC] underline-offset-2 hover:underline">source</a>}
      </p>
      <p className="mt-1 text-[9px] text-[#577390]">dates found on official websites by AI. patrols can change with weather and staffing, look for the red and yellow flags</p>
    </section>
  );
}
