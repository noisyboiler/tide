import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Shuffle } from "lucide-react";
import { api } from "../lib/api";
import { nudeMode } from "../lib/secret";

export function RandomBeachButton() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const nude = nudeMode();
  const onMap = pathname === "/map";
  const go = () => {
    setBusy(true);
    api<{ slug: string }>(nude ? "/random-beach?naturist=true" : "/random-beach").then((r) => navigate(`/beach/${r.slug}`)).catch(() => {}).finally(() => setBusy(false));
  };
  return (
    <button data-testid="global-random-beach-btn" onClick={go} disabled={busy} aria-label="Go to a random beach"
      className={`fixed z-[1001] flex items-center gap-1.5 rounded-full border border-[#1E3A57] bg-[#0B1724]/90 px-3 py-2 font-mono text-[11px] text-[#7DD3FC] shadow-[0_4px_20px_rgba(0,0,0,0.4)] backdrop-blur-md transition-colors hover:border-[#38BDF8] hover:text-white disabled:opacity-60 ${onMap ? "bottom-8 right-20 max-sm:bottom-auto max-sm:right-4 max-sm:top-[8.5rem]" : "bottom-4 left-4 max-md:bottom-20"} ${nude ? "border-[#FDBA74]/50 text-[#FDBA74]" : ""}`}>
      <Shuffle size={13} className={busy ? "animate-spin" : ""} /> {nude ? "random naturist beach" : "random beach"}
    </button>
  );
}
