import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { nudeMode } from "../lib/secret";
import { PhotoViewer, picCredit as credit } from "./PhotoViewer";
import { photoKey, uniquePics } from "../lib/photoKey";
import { ownerToken } from "../lib/owner";

interface Pic { url: string; title: string; artist: string | null; license: string | null; page: string | null; source?: string | null }


function BonusGallery({ testId, skipKey }: { testId: string; skipKey: string }) {
  const [pics, setPics] = useState<Pic[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const owner = ownerToken();
  const hide = (p: Pic) => api("/naturist-bonus/hide", { method: "POST", json: { token: owner, url: p.url } }).then(() => setPics((x) => (x || []).filter((y) => y.url !== p.url))).catch(() => {});
  useEffect(() => { api<{ photos: Pic[] }>("/naturist-bonus").then((r) => setPics(uniquePics(r.photos, new Set(skipKey ? skipKey.split("|").map(photoKey) : [])))).catch(() => setPics([])); }, [skipKey]);
  if (!pics?.length) return null;
  return (
    <div data-testid={testId} className="mt-3">
      <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#FDBA74]">bonus gallery</p>
      <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto">
        {open !== null && <PhotoViewer pics={pics} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />}
        {pics.map((p, i) => (
          <div key={p.url} className="relative w-40 shrink-0">
            <button type="button" onClick={() => setOpen(i)} aria-label={`Open ${p.title} full screen`} data-testid={`${testId}-${i}`} className="block w-40 text-left">
              <img src={p.url} alt={p.title} loading="lazy" title={credit(p)} data-copyright={credit(p)} data-license={p.license || undefined} className="h-28 w-40 rounded-lg object-cover" />
              <span className="mt-0.5 block truncate font-mono text-[9px] text-[#8BA2B9]">{credit(p)}</span>
            </button>
            {owner && <button type="button" data-testid={`${testId}-hide-${i}`} onClick={() => hide(p)} className="absolute right-1 top-1 rounded-full bg-black/75 px-2 py-0.5 font-mono text-[10px] text-white hover:bg-[#F87171]">hide</button>}
          </div>))}
      </div>
      <p className="mt-1 text-[9px] text-[#577390]">not from this beach · freely licensed photos from Wikimedia Commons, checked to show adults only in public naturist settings</p>
    </div>
  );
}

export function NaturistPeople({ lat, lon, name, town, testId, skipUrls = [] }: { lat: number; lon: number; name: string; town: string; testId: string; skipUrls?: string[] }) {
  const skipKey = skipUrls.join("|");
  const [adult, setAdult] = useState(() => nudeMode() || sessionStorage.getItem("tide-adult") === "1");
  const [pics, setPics] = useState<Pic[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!adult) return;
    setPics(null);
    api<{ photos: Pic[]; error?: boolean }>(`/naturist-people?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}&name=${encodeURIComponent(name)}&town=${encodeURIComponent(town)}`)
      .then((r) => { setPics(uniquePics(r.photos || [], new Set(skipKey ? skipKey.split("|").map(photoKey) : []))); setBusy(!!r.error); }).catch(() => setPics([]));
  }, [adult, lat, lon, name, town, skipKey]);
  if (!adult) return (
    <button data-testid={`${testId}-adult`} onClick={() => { sessionStorage.setItem("tide-adult", "1"); setAdult(true); }}
      className="mt-3 w-full rounded-xl border border-[#FDBA74]/40 px-3 py-2 text-left font-mono text-[11px] text-[#FDBA74] hover:bg-[#FDBA74]/10">
      show naturists at this beach · photos include nudity, 18+ only
    </button>
  );
  if (pics === null) return <p className="mt-3 font-mono text-[10px] text-[#8BA2B9]">looking for nude and naturist photos from this beach…</p>;
  const bonusSkip = [skipKey, ...pics.map((p) => p.url)].filter(Boolean).join("|");
  const bonus = nudeMode() && <BonusGallery testId={`${testId}-bonus`} skipKey={bonusSkip} />;
  if (!pics.length) return (<>
    {busy ? <p data-testid={`${testId}-limit`} className="mt-3 font-mono text-[10px] text-[#FDBA74]">the photo libraries' free limit has been reached for now · try again in a few minutes</p>
      : <p data-testid={`${testId}-none`} className="mt-3 font-mono text-[10px] text-[#8BA2B9]">no freely licensed nude photos from this beach found yet</p>}
    {bonus}
  </>);
  return (<>
    <div data-testid={testId} className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
      {open !== null && <PhotoViewer pics={pics} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />}
      {pics.map((p, i) => (
        <button key={p.url} type="button" onClick={() => setOpen(i)} aria-label={`Open ${p.title} full screen`} data-testid={`${testId}-${i}`} className="block w-40 shrink-0 text-left">
          <img src={p.url} alt={p.title} loading="lazy" title={credit(p)} data-copyright={credit(p)} data-license={p.license || undefined} className="h-28 w-40 rounded-lg object-cover" />
          <span className="mt-0.5 block truncate font-mono text-[9px] text-[#8BA2B9]">{credit(p)}</span>
        </button>
      ))}
    </div>
    {bonus}
  </>);
}
