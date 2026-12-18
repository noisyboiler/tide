import { useState } from "react";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg, NEW_WAVE_EVENT, Wave } from "../lib/api";
import { FocusPlace } from "../lib/focusPlace";
import { track } from "../lib/track";

export function ShareTideCardButton({ place }: { place: FocusPlace }) {
  const [busy, setBusy] = useState(false);
  const share = async () => {
    setBusy(true);
    try {
      const w = await api<Wave>("/waves/tide-card", { method: "POST", json: place });
      window.dispatchEvent(new CustomEvent<Wave>(NEW_WAVE_EVENT, { detail: w }));
      track("share_tide_card", { beach_name: place.name });
      toast.success(`Tides at ${place.name} shared as a Wave`);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <button data-testid="share-tide-card-btn" onClick={share} disabled={busy} title="share these tides as a wave" aria-label="Share these tides as a Wave"
      className="flex items-center gap-1 rounded-full border border-[#1E3A57] px-2 py-0.5 font-mono text-[10px] text-[#7DD3FC] transition-colors hover:bg-[#38BDF8] hover:text-[#070F18] disabled:opacity-50">
      <Send size={10} className={busy ? "animate-pulse" : ""} />share as a wave
    </button>
  );
}
