import { useState } from "react";
import { useLocation } from "react-router-dom";
import { ExternalLink, Minus, Music2, X } from "lucide-react";
import { track } from "../lib/track";

const SRC = "https://eigengrau.life";

export function EigengrauPlayer() {
  const [state, setState] = useState<"off" | "open" | "min">("off");
  const { pathname } = useLocation();
  const spot = pathname === "/" ? "bottom-6 left-4 sm:bottom-24 sm:left-auto sm:right-6" : pathname === "/map" ? "top-32 right-4 sm:top-20" : "bottom-6 right-4 sm:right-6";
  const mounted = state !== "off";
  const open = () => { if (state === "off") track("eigengrau_open"); setState("open"); };
  return (
    <>
      {mounted && (
        <div data-testid="eigengrau-panel" aria-hidden={state === "min"}
          className={state === "open"
            ? "tide-pop fixed bottom-20 right-4 z-[1100] w-[min(92vw,340px)] overflow-hidden rounded-2xl border border-[#1E3A57] bg-[#050B13] shadow-2xl sm:right-6"
            : "pointer-events-none fixed -left-[9999px] bottom-0 h-px w-px overflow-hidden opacity-0"}>
          <div className="flex items-center justify-between px-3 py-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#8BA2B9]">eigengrau · tap inside to hear it</p>
            <div className="flex items-center gap-1 text-[#8BA2B9]">
              <a href={SRC} target="_blank" rel="noreferrer" data-testid="eigengrau-new-tab" aria-label="Open eigengrau in a new tab" className="rounded p-1 hover:text-[#F0F9FF]"><ExternalLink size={14} /></a>
              <button data-testid="eigengrau-minimise" onClick={() => setState("min")} aria-label="Hide player, keep playing" className="rounded p-1 hover:text-[#F0F9FF]"><Minus size={14} /></button>
              <button data-testid="eigengrau-close" onClick={() => setState("off")} aria-label="Stop and close" className="rounded p-1 hover:text-[#FF6B6B]"><X size={14} /></button>
            </div>
          </div>
          <iframe src={SRC} title="eigengrau" allow="autoplay" data-testid="eigengrau-frame" className="block h-48 w-full border-0" />
        </div>
      )}
      <button data-testid="eigengrau-btn" onClick={() => (state === "open" ? setState("min") : open())} aria-label={state === "min" ? "Show eigengrau player" : "Play music from eigengrau"}
        className={`fixed ${spot} z-40 flex items-center gap-2 rounded-full border border-[#7DD3FC]/30 bg-[#0B1724]/85 px-3.5 py-2 font-mono text-[11px] lowercase text-[#C9DCEC] backdrop-blur-md transition-colors hover:border-[#38BDF8] hover:text-[#F0F9FF]`}>
        <Music2 size={14} className={state === "min" ? "animate-pulse text-[#38BDF8]" : "text-[#38BDF8]"} />
        {state === "min" ? "eigengrau playing" : "eigengrau"}
      </button>
    </>
  );
}
