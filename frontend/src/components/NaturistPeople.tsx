import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { nudeMode } from "../lib/secret";
import { PhotoViewer, picCredit as credit } from "./PhotoViewer";
import { photoKey, uniquePics } from "../lib/photoKey";
import { ownerToken } from "../lib/owner";
import { Shuffle, Sparkles } from "lucide-react";

interface Pic { url: string; title: string; artist: string | null; license: string | null; page: string | null; source?: string | null; level?: string | null }


const BONUS_SET = 8;
export const loadSurprise = () => api<{ photos: Pic[] }>("/skinny-dips").then((r) => r.photos.length >= 5 ? r.photos : api<{ photos: Pic[] }>("/naturist-bonus").then((x) => x.photos))
  .then((ps) => surpriseMix(uniquePics(ps, new Set())));
const shuffled = <T,>(a: T[]) => a.map((x) => [Math.random(), x] as const).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
const surpriseMix = (a: Pic[]) => {
  const full = shuffled(a.filter((p) => p.level === "full")), mild = shuffled(a.filter((p) => p.level !== "full")), out: Pic[] = [];
  while (full.length || mild.length) {
    for (let i = 0; i < 3 && mild.length; i++) out.push(mild.shift() as Pic);
    if (full.length) out.push(full.shift() as Pic);
  }
  return out;
};

function BonusGallery({ testId, skipKey }: { testId: string; skipKey: string }) {
  const [all, setAll] = useState<Pic[] | null>(null);
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  const [surprise, setSurprise] = useState<Pic[] | null>(null);
  const [surpriseAt, setSurpriseAt] = useState(0);
  const owner = ownerToken();
  const hide = (p: Pic) => api("/naturist-bonus/hide", { method: "POST", json: { token: owner, url: p.url } }).then(() => setAll((x) => (x || []).filter((y) => y.url !== p.url))).catch(() => {});
  useEffect(() => { api<{ photos: Pic[] }>("/naturist-bonus").then((r) => setAll(uniquePics(r.photos, new Set(skipKey ? skipKey.split("|").map(photoKey) : [])))).catch(() => setAll([])); }, [skipKey]);
  if (!all?.length) return null;
  const pages = Math.ceil(all.length / BONUS_SET);
  const pics = all.slice((page % pages) * BONUS_SET, (page % pages) * BONUS_SET + BONUS_SET);
  const shuffle = () => { setOpen(null); if (page + 1 >= pages) { setAll(shuffled(all)); setPage(0); } else setPage(page + 1); };
  return (
    <div data-testid={testId} className="mt-3">
      <div className="flex items-center justify-between gap-2">
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#FDBA74]">bonus gallery</p>
        <div className="flex gap-2">
        <button type="button" data-testid={`${testId}-surprise`} onClick={() => { setOpen(null); loadSurprise().then((u) => { setSurpriseAt(0); setSurprise(u.length ? u : surpriseMix(all)); }).catch(() => setSurprise(surpriseMix(all))); }}
          className="flex items-center gap-1 rounded-full bg-[#FDBA74] px-3 py-1 font-mono text-[10px] font-semibold text-[#070F18] transition-transform hover:scale-105">
          <Sparkles className="h-3 w-3" /> surprise me
        </button>
        {all.length > BONUS_SET && <button type="button" data-testid={`${testId}-shuffle`} onClick={shuffle}
          className="flex items-center gap-1 rounded-full border border-[#FDBA74]/40 px-3 py-1 font-mono text-[10px] text-[#FDBA74] transition-colors hover:bg-[#FDBA74]/10">
          <Shuffle className="h-3 w-3" /> shuffle
        </button>}
        </div>
      </div>
      {surprise && <PhotoViewer pics={surprise} index={surpriseAt} onIndex={setSurpriseAt} onClose={() => setSurprise(null)} />}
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
  if (pics === null) return (<>
    <p className="mt-3 font-mono text-[10px] text-[#8BA2B9]">looking for nude and naturist photos from this beach…</p>
    {nudeMode() && <BonusGallery testId={`${testId}-bonus`} skipKey={skipKey} />}
  </>);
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

export function SurpriseButton({ testId }: { testId: string }) {
  const [pics, setPics] = useState<Pic[] | null>(null);
  const [at, setAt] = useState(0);
  const [busy, setBusy] = useState(false);
  if (!nudeMode()) return null;
  const go = () => { setBusy(true); loadSurprise().then((u) => { if (u.length) { setAt(0); setPics(u); } }).catch(() => {}).finally(() => setBusy(false)); };
  return (<>
    <button type="button" data-testid={testId} onClick={go} disabled={busy}
      className="flex items-center gap-1.5 rounded-full bg-[#FDBA74] px-4 py-2 font-mono text-[11px] font-semibold text-[#070F18] transition-transform hover:scale-105 disabled:opacity-60">
      <Sparkles className="h-3.5 w-3.5" /> {busy ? "finding…" : "surprise me"}
    </button>
    {pics && <PhotoViewer pics={pics} index={at} onIndex={setAt} onClose={() => setPics(null)} />}
  </>);
}
