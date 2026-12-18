import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, LocateFixed, Plus, Shuffle } from "lucide-react";
import { toast } from "sonner";
import { api, mediaUrl } from "../lib/api";
import { Bg, thumbOf } from "./RotatingBackground";
import { CoastalUploadForm, REGION_LABELS } from "./CoastalUploadForm";

const STEP = 36;
const MENU_REGIONS = ["dorset", "jersey", "cornwall"];

const km = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};

export function CoastalCoverPicker({ selected, onPick }: { selected?: string; onPick: (url: string) => void }) {
  const [list, setList] = useState<Bg[]>([]);
  const [count, setCount] = useState(STEP);
  const [filter, setFilter] = useState<string>("all");
  const [me, setMe] = useState<{ lat: number; lon: number } | null>(null);
  const [uploading, setUploading] = useState(false);

  const load = () => api<Bg[]>("/coastal-photos").then(setList).catch(() => setList([]));
  useEffect(() => {
    load();
  }, []);

  const nearMe = () =>
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setMe({ lat: p.coords.latitude, lon: p.coords.longitude });
        setFilter("near");
        setCount(STEP);
      },
      () => toast.error("Couldn't get your location. Pick a region instead"),
    );

  const shown = useMemo(() => {
    if (filter === "near" && me)
      return list
        .flatMap((b) => (typeof b.lat === "number" && typeof b.lon === "number" ? [{ b, d: km(me, { lat: b.lat, lon: b.lon }) }] : []))
        .sort((x, y) => x.d - y.d)
        .map(({ b, d }) => ({ ...b, dist: Math.round(d) }));
    return (filter === "all" ? list : list.filter((b) => b.region === filter)).map((b) => ({ ...b, dist: undefined as number | undefined }));
  }, [list, filter, me]);

  const chip = (on: boolean) => `rounded-full border px-3 py-1 text-xs font-semibold transition ${on ? "border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]" : "border-[#1E3A57] text-[#8BA2B9] hover:border-[#38BDF8]"}`;
  if (!list.length) return <p className="py-6 text-center text-xs text-[#577390]">Loading coastal photos…</p>;
  return (
    <div data-testid="coastal-cover-picker">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button type="button" data-testid="coastal-filter-all" onClick={() => setFilter("all")} className={chip(filter === "all")}>All</button>
        <button type="button" data-testid="coastal-filter-near" onClick={nearMe} className={`${chip(filter === "near")} flex items-center gap-1`}><LocateFixed size={12} /> Near me</button>
        <div className="group relative" data-testid="coastal-region-menu">
          <button type="button" data-testid="coastal-region-menu-btn" className={`${chip(MENU_REGIONS.includes(filter))} flex items-center gap-1`}>
            {MENU_REGIONS.includes(filter) ? REGION_LABELS[filter] : "Region"} <ChevronDown size={12} />
          </button>
          <div className="invisible absolute left-0 top-full z-20 pt-1 opacity-0 transition group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
            <div className="w-36 overflow-hidden rounded-xl border border-[#1E3A57] bg-[#0B1724] shadow-xl">
              {MENU_REGIONS.map((r) => (
                <button type="button" key={r} data-testid={`coastal-region-${r}`} onClick={() => { setFilter(r); setCount(STEP); }}
                  className={`block w-full px-3 py-2 text-left text-sm hover:bg-[#102235] ${filter === r ? "text-[#38BDF8]" : ""}`}>
                  {REGION_LABELS[r]} <span className="font-mono text-[10px] text-[#577390]">{list.filter((b) => b.region === r).length}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
        <button type="button" data-testid="coastal-cover-random-btn" onClick={() => shown.length && onPick(shown[Math.floor(Math.random() * shown.length)].url)} className={`${chip(false)} flex items-center gap-1`}>
          <Shuffle size={12} /> Surprise me
        </button>
        <button type="button" data-testid="coastal-upload-toggle-btn" onClick={() => setUploading(!uploading)} className={`${chip(uploading)} ml-auto flex items-center gap-1`}>
          <Plus size={12} /> Share yours
        </button>
      </div>
      {uploading && <CoastalUploadForm onDone={(b) => { setUploading(false); load(); onPick(b.url); }} />}
      <div className="grid max-h-64 grid-cols-3 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-4">
        {shown.length === 0 && <p className="col-span-full py-4 text-center text-xs text-[#577390]">No photos here yet. Share the first one</p>}
        {shown.slice(0, count).map((b, i) => (
          <button type="button" key={b.url} data-testid={`coastal-cover-option-${i}`} onClick={() => onPick(b.url)} title={`${b.title} · ${b.artist}`}
            className={`relative aspect-[3/2] overflow-hidden rounded-md border-2 transition ${selected === b.url ? "border-[#38BDF8]" : "border-transparent hover:border-[#1E3A57]"}`}>
            <img src={b.uploaded ? mediaUrl(b.url) : thumbOf(b.url)} alt={b.title} loading="lazy" className="h-full w-full object-cover" />
            {(b.dist !== undefined || b.uploaded) && (
              <span className="absolute bottom-1 left-1 rounded bg-[#070F18]/75 px-1 font-mono text-[9px]">{b.dist !== undefined ? `${b.dist} km` : "shared"}</span>
            )}
            {selected === b.url && <span className="absolute right-1 top-1 rounded-full bg-[#38BDF8] p-0.5 text-[#070F18]"><Check size={12} /></span>}
          </button>
        ))}
        {count < shown.length && (
          <button type="button" data-testid="coastal-cover-more-btn" onClick={() => setCount((c) => c + STEP)} className="col-span-full rounded-md py-2 text-xs font-semibold text-[#38BDF8] hover:bg-[#102235]">
            Show more ({shown.length - count} left)
          </button>
        )}
      </div>
    </div>
  );
}
