import { useEffect, useRef, useState } from "react";
import { Loader2, Search, TreePalm, X } from "lucide-react";
import { SafetyBadge } from "./SafetyBadge";
import { Link, useNavigate } from "react-router-dom";
import { thumbOf } from "./RotatingBackground";
import { api, mediaUrl } from "../lib/api";
import { FocusPlace, setFocusPlace, useFocusPlace } from "../lib/focusPlace";
import { useMyLocation } from "../lib/location";
import { track } from "../lib/track";

export function BeachSearch({ className = "", go = false, small = false }: { className?: string; go?: boolean; small?: boolean }) {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<FocusPlace[] | null>(null);
  const [busy, setBusy] = useState(false);
  const focus = useFocusPlace();
  const me = useMyLocation();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    clearTimeout(timer.current);
    setResults(null);
    if (q.trim().length < 2) return;
    const bias = me.lat !== undefined && me.lon !== undefined ? `&lat=${me.lat}&lon=${me.lon}` : "";
    timer.current = setTimeout(() => {
      setBusy(true);
      api<FocusPlace[]>(`/beaches?q=${encodeURIComponent(q.trim())}${bias}`)
        .then((r) => { setResults(r); track("beach_search", { search_term: q.trim(), results_count: r.length }); })
        .catch(() => setResults([])).finally(() => setBusy(false));
    }, 350);
    return () => clearTimeout(timer.current);
  }, [q, me.lat, me.lon]);

  const pick = (b: FocusPlace) => {
    track("beach_select", { beach_name: b.name, beach_area: b.area });
    setQ("");
    if (go && b.slug) navigate(`/beach/${b.slug}`);
    else setFocusPlace(b);
  };

  return (
    <div data-testid="beach-search" className={`relative ${small ? "w-[min(280px,80vw)]" : "w-[min(420px,88vw)]"} ${className}`}>
      <label className={`flex items-center gap-2.5 rounded-full border border-[#7DD3FC]/30 bg-[#070F18]/65 ${small ? "px-3.5 py-1.5" : "px-5 py-3"} shadow-[0_10px_40px_rgba(2,8,18,0.45)] backdrop-blur-xl transition-colors focus-within:border-[#38BDF8]`}>
        <Search size={small ? 14 : 17} className="shrink-0 text-[#7DD3FC]" />
        <input data-testid="beach-search-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="search for a beach"
          aria-label="Search for a beach" className={`w-full bg-transparent ${small ? "text-xs" : "text-sm"} text-[#F0F9FF] outline-none placeholder:text-[#8BA2B9]`} />
        {busy ? <Loader2 size={15} className="animate-spin text-[#577390]" />
          : q && <button data-testid="beach-search-clear-btn" onClick={() => setQ("")} aria-label="Clear search"><X size={15} className="text-[#8BA2B9]" /></button>}
      </label>
      {q.trim().toLowerCase() === "nude" && (
        <Link to="/naturist" data-testid="secret-naturist-link" className="tide-rise absolute left-0 top-full z-50 mt-2 rounded-full border border-[#FDBA74]/50 bg-[#0B1724]/95 px-4 py-1.5 font-mono text-[11px] text-[#FDBA74] hover:text-white">psst… naturist beaches →</Link>
      )}
      {results && q.trim().toLowerCase() !== "nude" && (
        <ul data-testid="beach-search-results" className={`tide-rise max-h-[28rem] ${go || small ? "absolute z-40 w-[min(420px,88vw)] left-0 right-0 top-full mt-2 max-h-[70vh]" : "mt-2"} overflow-y-auto rounded-2xl border border-[#1E3A57] bg-[#0B1724]/95 p-1.5 shadow-2xl backdrop-blur-xl`}>
          {results.length === 0 && <li className="px-3 py-2.5 text-xs text-[#8BA2B9]">no beaches found, try another name</li>}
          {results.map((b, i) => (
            <li key={`${b.lat},${b.lon}`}>
              <button data-testid={`beach-search-result-${i}`} onClick={() => pick(b)} className="group flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-[#102235]">
                {b.photo
                  ? <img src={thumbOf(mediaUrl(b.photo))} alt="" loading="lazy" data-testid={`beach-search-thumb-${i}`} className="h-16 w-24 shrink-0 rounded-lg object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                  : <span className="flex h-16 w-24 shrink-0 items-center justify-center rounded-lg bg-[#102235]"><TreePalm size={15} className="text-[#38BDF8]" /></span>}
                {(b.photos?.length ?? 0) > 1 && (
                  <span className="-ml-1.5 flex shrink-0 flex-col gap-1" data-testid={`beach-search-more-photos-${i}`}>
                    {b.photos!.slice(1, 3).map((u) => <img key={u} src={thumbOf(mediaUrl(u))} alt="" loading="lazy" className="h-[30px] w-[30px] rounded-md object-cover opacity-85" />)}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-[#F0F9FF]">{b.name}</span>
                  <span className="block truncate text-[11px] text-[#8BA2B9]">{b.area}</span>
                  {b.safety && <SafetyBadge s={b.safety} testId={`beach-search-safety-${i}`} />}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!go && focus && !results && (
        <p data-testid="beach-focus-chip" className="mx-auto mt-2 flex w-fit items-center gap-2 rounded-full bg-[#070F18]/60 px-3 py-1 font-mono text-[10px] text-[#C9DCEC] backdrop-blur-md">
          showing tides for {focus.slug
            ? <Link to={`/beach/${focus.slug}`} data-testid="beach-focus-page-link" title="open the beach page" className="text-[#7DD3FC] underline-offset-2 hover:underline">{focus.name}</Link>
            : <span className="text-[#7DD3FC]">{focus.name}</span>}
          <button data-testid="beach-focus-clear-btn" onClick={() => setFocusPlace(null)} aria-label="Back to the photo's location"><X size={12} className="text-[#8BA2B9] hover:text-white" /></button>
        </p>
      )}
    </div>
  );
}
