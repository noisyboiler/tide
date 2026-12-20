import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, ExternalLink, X } from "lucide-react";

export interface ViewPic { url: string; title?: string; artist?: string | null; license?: string | null; page?: string | null; source?: string | null }

export const picCredit = (p: ViewPic) => `${p.license && /public domain|cc0/i.test(p.license) ? "Public domain" : `© ${p.artist || "Wikimedia Commons contributor"}`}${p.license && !/public domain/i.test(p.license) ? `, ${p.license}` : ""}`;
const big = (u: string) => u.replace(/\/\d+px-/, "/1600px-");

export function PhotoViewer({ pics, index, onIndex, onClose }: { pics: ViewPic[]; index: number; onIndex: (i: number) => void; onClose: () => void }) {
  const touch = useRef<number | null>(null);
  const n = pics.length;
  const go = (d: number) => onIndex((index + d + n) % n);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const p = pics[index];
  if (!p) return null;
  return createPortal(
    <div data-testid="photo-viewer" role="dialog" aria-label="Photo viewer" className="fixed inset-0 z-[2147483000] flex flex-col bg-black/95"
      onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => { const s = touch.current; touch.current = null; if (s == null) return; const dx = e.changedTouches[0].clientX - s; if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1); }}>
      <div className="flex items-center justify-between px-4 py-3 font-mono text-xs text-[#C9DCEC]">
        <span data-testid="photo-viewer-count">{index + 1} / {n}</span>
        <button data-testid="photo-viewer-close" onClick={onClose} aria-label="Close" className="rounded-full p-2 hover:bg-white/10"><X size={20} /></button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        <img key={p.url} src={big(p.url)} onError={(e) => { if (e.currentTarget.src !== p.url) e.currentTarget.src = p.url; }} alt={p.title || "naturist beach photo"}
          data-testid="photo-viewer-image" data-copyright={picCredit(p)} className="tide-rise h-full w-full select-none object-contain" draggable={false} />
        {n > 1 && <>
          <button data-testid="photo-viewer-prev" onClick={() => go(-1)} aria-label="Previous photo" className="absolute left-2 rounded-full bg-black/50 p-3 text-white hover:bg-black/80 max-sm:hidden"><ChevronLeft size={22} /></button>
          <button data-testid="photo-viewer-next" onClick={() => go(1)} aria-label="Next photo" className="absolute right-2 rounded-full bg-black/50 p-3 text-white hover:bg-black/80 max-sm:hidden"><ChevronRight size={22} /></button>
        </>}
      </div>
      <div className="px-4 pb-6 pt-3 text-center">
        {p.title && <p data-testid="photo-viewer-title" className="truncate text-sm text-white">{p.title}</p>}
        <p data-testid="photo-viewer-credit" className="mt-1 font-mono text-[11px] text-[#8BA2B9]">{picCredit(p)} · {p.source ? `via ${p.source}` : "Wikimedia Commons"}
          {p.page && <a href={p.page} target="_blank" rel="noreferrer" data-testid="photo-viewer-source" className="ml-2 inline-flex items-center gap-1 text-[#FDBA74] hover:underline">source <ExternalLink size={11} /></a>}</p>
        {n > 1 && <p className="mt-1 font-mono text-[10px] text-[#577390] sm:hidden">swipe for the next photo</p>}
      </div>
    </div>, document.body);
}
