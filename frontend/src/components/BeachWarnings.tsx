import { ListedSchools, ListSchoolForm } from "./SchoolListings";
import { useEffect, useState } from "react";
import { AlertTriangle, CloudLightning, Droplets, Waves, Wind } from "lucide-react";
import { api } from "../lib/api";

export interface SurfSafety { level: "safe" | "caution" | "unsafe" | "flat"; label: string; reasons?: string[]; stats?: string; advice?: string; beginner?: { ok: boolean; label: string; why: string } }
interface Warn { level: "danger" | "warn"; kind: string; text: string }
interface Bundle { surf: SurfSafety | null; warnings: Warn[] }

const cache: Record<string, Promise<Bundle>> = {};
export function useBeachWarnings(slug: string) {
  const [d, setD] = useState<Bundle | null>(null);
  useEffect(() => {
    setD(null);
    (cache[slug] ||= api<Bundle>(`/beach-pages/${slug}/warnings`)).then(setD).catch(() => { delete cache[slug]; });
  }, [slug]);
  return d;
}

export const SURF_TONE: Record<string, string> = {
  safe: "border-[#4ADE80]/50 bg-[#4ADE80]/15 text-[#86EFAC]",
  caution: "border-[#FBBF24]/50 bg-[#FBBF24]/15 text-[#FCD34D]",
  unsafe: "border-[#F87171]/60 bg-[#F87171]/15 text-[#FCA5A5]",
  flat: "border-[#8BA2B9]/40 bg-[#8BA2B9]/10 text-[#C9DCEC]",
};
const ICON: Record<string, typeof Wind> = { thunder: CloudLightning, gusts: Wind, "big-waves": Waves, sewage: Droplets, "sewage-recent": Droplets, reports: Droplets, water: Droplets, "rain-pollution": Droplets };

export function BeachWarnings({ slug }: { slug: string }) {
  const d = useBeachWarnings(slug);
  if (!d?.warnings.length) return null;
  return (
    <div data-testid="beach-warnings" role="alert" className="relative z-20 mt-6 space-y-2">
      {d.warnings.map((x) => {
        const Icon = ICON[x.kind] || AlertTriangle;
        const tone = x.level === "danger" ? "border-[#FF6B6B]/60 bg-[#3A0F14]/85 text-[#FFB4B4]" : "border-[#FBBF24]/50 bg-[#2A2108]/85 text-[#FCD34D]";
        return (
          <p key={x.kind} data-testid={`beach-warning-${x.kind}`} className={`flex items-start gap-2 rounded-2xl border px-4 py-3 text-sm font-semibold backdrop-blur-md sm:text-base ${tone}`}>
            <Icon size={18} className="mt-0.5 shrink-0" /> {x.text}
          </p>
        );
      })}
    </div>
  );
}

interface School { name: string; km: number; kind: string; website?: string | null; phone?: string | null; lat: number; lon: number }

function SurfSchools({ slug, name }: { slug: string; name: string }) {
  const [d, setD] = useState<School[] | null | undefined>(undefined);
  useEffect(() => { api<{ items: School[] }>(`/beach-pages/${slug}/surf-schools`).then((r) => setD(r.items)).catch(() => setD(null)); }, [slug]);
  const search = `https://www.google.com/maps/search/${encodeURIComponent(`surf school near ${name}`)}`;
  if (d === undefined) return <p data-testid="surf-schools-loading" className="mt-2 font-mono text-[11px] text-[#8BA2B9]">finding surf schools nearby…</p>;
  return (
    <div data-testid="surf-schools" className="mt-2">
      {d?.length ? <ul className="mt-2 space-y-1.5">{d.map((x, i) => (
        <li key={x.name} data-testid={`surf-school-${i}`} className="flex flex-wrap items-baseline gap-x-2 text-sm">
          <a href={x.website || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(x.name)}`} target="_blank" rel="noopener noreferrer" className="text-white hover:text-[#86EFAC] hover:underline">{x.name}</a>
          <span className="font-mono text-[10px] text-[#8BA2B9]">{x.kind === "surf shop" ? "surf shop · may offer lessons" : x.kind} · {x.km} km</span>
          {x.phone && <a href={`tel:${x.phone}`} className="font-mono text-[10px] text-[#7DD3FC]">{x.phone}</a>}
        </li>))}</ul>
        : <p className="mt-1 text-sm text-[#C9DCEC]">no other surf schools are mapped within 15 km yet.</p>}
      <p className="mt-2 font-mono text-[10px] text-[#577390]">{d?.length ? "from OpenStreetMap contributors · " : ""}<a data-testid="surf-schools-search" href={search} target="_blank" rel="noopener noreferrer" className="text-[#7DD3FC] underline">search all surf schools near {name}</a></p>
    </div>
  );
}

export function SurfSafeBadge({ slug, name }: { slug: string; name: string }) {
  const s = useBeachWarnings(slug)?.surf;
  if (!s) return null;
  return (
    <div data-testid="surf-safety" className="mt-3 max-w-xl">
      <span data-testid="surf-safety-badge" className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-xs font-semibold uppercase tracking-wider ${SURF_TONE[s.level]}`}>
        <Waves size={13} /> {s.label}
      </span>
      <span className="ml-2 font-mono text-[11px] text-[#8BA2B9]">for average surfers · {s.stats}</span>
      <p data-testid="surf-safety-advice" className="mt-1.5 text-sm text-[#C9DCEC]">{s.reasons?.length ? `${s.reasons.join("; ")}. ` : ""}{s.advice}</p>
      {s.beginner && <p data-testid="surf-safety-beginner" className="mt-2 flex flex-wrap items-center gap-2 text-sm text-[#C9DCEC]">
        <span data-testid="surf-safety-beginner-badge" className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wider ${s.beginner.ok ? SURF_TONE.safe : s.level === "unsafe" ? SURF_TONE.unsafe : SURF_TONE.caution}`}>{s.beginner.label}</span>
        <span>{s.beginner.why}</span></p>}
      <div data-testid="surf-school-box" className="mt-2 rounded-2xl border border-[#4ADE80]/30 bg-[#06161A]/70 p-3 backdrop-blur-md">
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#86EFAC]">learn to surf nearby</p>
        <ListedSchools slug={slug} />
        {s.beginner?.ok && <SurfSchools slug={slug} name={name} />}
        <ListSchoolForm slug={slug} name={name} />
        <a href="/surf-schools" data-testid="surf-school-directory-link" className="ml-3 font-mono text-[11px] text-[#8BA2B9] hover:text-white hover:underline">all surf schools →</a>
      </div>
    </div>
  );
}
