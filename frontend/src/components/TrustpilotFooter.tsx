import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { X } from "lucide-react";

const DOMAIN = "tide.cool";
const BUSINESS_ID = "6b312459a5702842b7edc2df";
const REVIEW_URL = `https://www.trustpilot.com/evaluate/${DOMAIN}`;
declare global { interface Window { Trustpilot?: { loadFromElement: (el: HTMLElement, force?: boolean) => void } } }

function TrustBox() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let tries = 0;
    const t = window.setInterval(() => {
      if (window.Trustpilot && ref.current) { window.Trustpilot.loadFromElement(ref.current, true); window.clearInterval(t); }
      else if (++tries > 20) window.clearInterval(t);
    }, 500);
    return () => window.clearInterval(t);
  }, []);
  return (
    <div ref={ref} data-testid="trustpilot-widget" className="trustpilot-widget min-h-[24px] w-[220px]" data-locale="en-GB" data-template-id="5419b732fbfb950b10de65e5"
      data-businessunit-id={BUSINESS_ID} data-style-height="24px" data-style-width="100%" data-theme="dark" data-token="">
      <a href={`https://uk.trustpilot.com/review/${DOMAIN}`} target="_blank" rel="noopener noreferrer" className="font-mono text-[11px] text-[#00B67A]">review us on Trustpilot</a>
    </div>
  );
}

export function TrustpilotFooter() {
  const { pathname } = useLocation();
  if (pathname === "/map") return null;
  return (
    <div data-testid="trustpilot-bar" className="relative z-30 flex items-center gap-3 border-b border-[#1E3A57]/60 bg-[#070F18] px-4 py-1.5 sm:px-6">
      <TrustBox />
      <a data-testid="trustpilot-write-review" href={REVIEW_URL} target="_blank" rel="noopener noreferrer"
        className="shrink-0 rounded-full bg-[#00B67A] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-white transition-colors hover:bg-[#00A06B]">write a review</a>
    </div>
  );
}

export function ReviewPrompt() {
  const { pathname } = useLocation();
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (localStorage.getItem("tide-review-asked")) return;
    let seen = 0;
    try { seen = JSON.parse(localStorage.getItem("tide-recent") || "[]").length; } catch { /* ignore */ }
    if (seen >= 3 && pathname.startsWith("/beach/")) {
      const t = window.setTimeout(() => setShow(true), 20000);
      return () => window.clearTimeout(t);
    }
  }, [pathname]);
  const close = () => { localStorage.setItem("tide-review-asked", "1"); setShow(false); };
  if (!show) return null;
  return (
    <div data-testid="review-prompt" role="dialog" aria-label="Review Tide on Trustpilot"
      className="fixed bottom-24 left-1/2 z-[1200] w-[min(92vw,380px)] -translate-x-1/2 rounded-2xl border border-[#00B67A]/50 bg-[#0B1724]/95 p-4 shadow-2xl backdrop-blur-md md:bottom-6 md:left-auto md:right-6 md:translate-x-0">
      <button data-testid="review-prompt-close" onClick={close} aria-label="Close" className="absolute right-3 top-3 text-[#8BA2B9] hover:text-white"><X size={16} /></button>
      <p className="pr-6 font-display text-base font-semibold text-white">enjoying Tide?</p>
      <p className="mt-1 text-sm text-[#C9DCEC]">a quick review on Trustpilot helps more people find clean, safe beaches and keeps the sewage tracker going.</p>
      <div className="mt-3 flex gap-2">
        <a data-testid="review-prompt-write" href={REVIEW_URL} target="_blank" rel="noopener noreferrer" onClick={close}
          className="rounded-full bg-[#00B67A] px-4 py-2 font-mono text-[11px] font-semibold text-white transition-colors hover:bg-[#00A06B]">write a review</a>
        <button data-testid="review-prompt-later" onClick={close} className="rounded-full border border-[#1E3A57] px-4 py-2 font-mono text-[11px] text-[#C9DCEC] hover:text-white">not now</button>
      </div>
    </div>
  );
}
