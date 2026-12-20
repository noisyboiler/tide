import { useEffect, useRef, useState } from "react";
import { Loader2, MapPin, Search, TreePalm, X } from "lucide-react";
import { api } from "../lib/api";
import { isSecretWord } from "../lib/secret";

export interface MapHit { kind: "beach" | "place"; name: string; area: string; lat: number; lon: number; zoom: number; slug?: string }

export function MapSearch({ onPick, onSecret, placesOnly, placeholder = "fly to a beach or town" }: { onPick: (h: MapHit) => void; onSecret?: () => void; placesOnly?: boolean; placeholder?: string }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<MapHit[] | null>(null);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  const picked = useRef(false);
  useEffect(() => {
    const term = q.trim();
    if (isSecretWord(term)) { setHits(null); onSecret?.(); return; }
    if (picked.current) { picked.current = false; return; }
    const id = ++seq.current;
    if (term.length < 2) { setHits(null); setBusy(false); return; }
    const t = setTimeout(() => {
      setBusy(true);
      api<{ items: MapHit[] }>(`/map-search?q=${encodeURIComponent(term)}`)
        .then((r) => id === seq.current && setHits(placesOnly ? r.items.filter((h) => h.kind === "place").map((h) => ({ ...h, zoom: h.name === h.area ? 6 : 10 })) : r.items)).catch(() => id === seq.current && setHits([]))
        .finally(() => id === seq.current && setBusy(false));
    }, 300);
    return () => clearTimeout(t);
  }, [q]);
  const pick = (h: MapHit) => { onPick(h); seq.current++; picked.current = true; setHits(null); setBusy(false); setQ(h.name); };
  return (
    <div data-testid="map-search" className="relative w-[min(92vw,420px)]">
      {hits && (
        <ul data-testid="map-search-results" className="absolute bottom-full mb-2 max-h-72 w-full overflow-y-auto rounded-2xl border border-[#1E3A57] bg-[#0B1724]/95 p-1 backdrop-blur-xl">
          {hits.length === 0 && <li data-testid="map-search-empty" className="px-3 py-2.5 text-sm text-[#8BA2B9]">{placesOnly ? "no town or country found" : "no beach or town found"}</li>}
          {hits.map((h, i) => (
            <li key={`${h.kind}-${h.slug ?? h.name}-${i}`}>
              <button data-testid={`map-search-result-${i}`} onClick={() => pick(h)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-[#102235]">
                {h.kind === "beach" ? <TreePalm size={15} className="shrink-0 text-[#38BDF8]" /> : <MapPin size={15} className="shrink-0 text-[#FF6B6B]" />}
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-[#F0F9FF]">{h.name}</span>
                  <span className="block truncate text-[11px] text-[#8BA2B9]">{h.kind === "beach" ? "beach" : "town"} · {h.area}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <label className="flex items-center gap-3 rounded-full border border-[#1E3A57] bg-[#0B1724]/90 px-5 py-3 backdrop-blur-xl focus-within:border-[#38BDF8]">
        {busy ? <Loader2 size={17} className="animate-spin text-[#8BA2B9]" /> : <Search size={17} className="text-[#8BA2B9]" />}
        <input data-testid="map-search-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder}
          onKeyDown={(e) => { if (e.key === "Enter" && hits?.[0]) pick(hits[0]); if (e.key === "Escape") setHits(null); }}
          className="min-w-0 flex-1 bg-transparent text-sm text-[#F0F9FF] placeholder:text-[#577390] focus:outline-none" />
        {q && <button data-testid="map-search-clear" onClick={() => { setQ(""); setHits(null); }} aria-label="Clear search" className="text-[#8BA2B9] hover:text-[#F0F9FF]"><X size={15} /></button>}
      </label>
    </div>
  );
}
