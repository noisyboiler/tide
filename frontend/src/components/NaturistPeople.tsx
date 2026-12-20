import { useEffect, useState } from "react";
import { api } from "../lib/api";

interface Pic { url: string; title: string; artist: string | null; license: string | null; page: string | null }

const credit = (p: Pic) => `${p.license && /public domain|cc0/i.test(p.license) ? "Public domain" : `© ${p.artist || "Wikimedia Commons contributor"}`}${p.license && !/public domain/i.test(p.license) ? `, ${p.license}` : ""}`;

export function NaturistPeople({ lat, lon, name, town, testId }: { lat: number; lon: number; name: string; town: string; testId: string }) {
  const [adult, setAdult] = useState(() => sessionStorage.getItem("tide-adult") === "1");
  const [pics, setPics] = useState<Pic[] | null>(null);
  useEffect(() => {
    if (!adult) return;
    setPics(null);
    api<{ photos: Pic[] }>(`/naturist-people?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}&name=${encodeURIComponent(name)}&town=${encodeURIComponent(town)}`)
      .then((r) => setPics(r.photos || [])).catch(() => setPics([]));
  }, [adult, lat, lon, name, town]);
  if (!adult) return (
    <button data-testid={`${testId}-adult`} onClick={() => { sessionStorage.setItem("tide-adult", "1"); setAdult(true); }}
      className="mt-3 w-full rounded-xl border border-[#FDBA74]/40 px-3 py-2 text-left font-mono text-[11px] text-[#FDBA74] hover:bg-[#FDBA74]/10">
      show naturists at this beach · photos include nudity, 18+ only
    </button>
  );
  if (pics === null) return <p className="mt-3 font-mono text-[10px] text-[#8BA2B9]">looking for naturist photos from this beach…</p>;
  if (!pics.length) return <p data-testid={`${testId}-none`} className="mt-3 font-mono text-[10px] text-[#8BA2B9]">no naturist photos from this beach on Wikimedia Commons yet</p>;
  return (
    <div data-testid={testId} className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
      {pics.map((p, i) => (
        <a key={p.url} href={p.page || p.url} target="_blank" rel="noreferrer" data-testid={`${testId}-${i}`} className="block w-40 shrink-0">
          <img src={p.url} alt={p.title} loading="lazy" title={credit(p)} data-copyright={credit(p)} data-license={p.license || undefined} className="h-28 w-40 rounded-lg object-cover" />
          <span className="mt-0.5 block truncate font-mono text-[9px] text-[#8BA2B9]">{credit(p)}</span>
        </a>
      ))}
    </div>
  );
}
