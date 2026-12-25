import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router-dom";
import { Heart, Loader2, X } from "lucide-react";
import { api } from "../lib/api";
import { nudeMode } from "../lib/secret";

interface Opt { lookup_key: string; amount: number }

export function DonateDialog({ onClose }: { onClose: () => void }) {
  const [opts, setOpts] = useState<Opt[]>([]);
  const [pick, setPick] = useState("donate_5");
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [first, setFirst] = useState("");
  const [show, setShow] = useState(true);
  useEffect(() => { api<{ presets: Opt[] }>("/donations/options").then((r) => setOpts(r.presets)).catch(() => setErr("donations are out of reach right now")); }, []);
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  const pounds = Number(custom);
  const useCustom = custom !== "";
  const valid = useCustom ? Number.isInteger(pounds) && pounds >= 1 && pounds <= 500 : !!pick;
  const go = () => {
    setBusy(true); setErr("");
    api<{ checkout_url: string }>("/donations/checkout", { method: "POST", json: { ...(useCustom ? { custom_pounds: pounds } : { lookup_key: pick }), origin_url: window.location.origin, first_name: first.trim(), show_name: show && !!first.trim() } })
      .then((r) => { window.location.href = r.checkout_url; }).catch(() => { setErr("couldn't open the payment page, please try again"); setBusy(false); });
  };
  return createPortal(
    <div data-testid="donate-dialog" role="dialog" aria-modal="true" className="fixed inset-0 z-[3000] flex items-center justify-center bg-[#030810]/80 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="relative w-full max-w-md rounded-3xl border border-[#1E3A57] bg-[#0B1724] p-6 text-[#E6F0F8] shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <button data-testid="donate-close" onClick={onClose} aria-label="Close" className="absolute right-4 top-4 rounded-full p-1.5 text-[#8BA2B9] hover:bg-white/10 hover:text-white"><X size={16} /></button>
        <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#F472B6]"><Heart size={12} /> keep the sewage tracker free</p>
        <h2 className="mt-2 font-display text-2xl font-bold">help keep Tide free for every swimmer</h2>
        <p className="mt-2 text-sm text-[#C9DCEC]">Tide tracks sewage spills, water quality and visitor reports at beaches for free, with no ads in the way. a small gift pays for the data and keeps it running.</p>
        <div className="mt-5 grid grid-cols-4 gap-2">{opts.map((o) => (
          <button key={o.lookup_key} data-testid={`donate-${o.lookup_key}`} aria-pressed={!useCustom && pick === o.lookup_key} onClick={() => { setPick(o.lookup_key); setCustom(""); }}
            className={`min-h-12 rounded-2xl border font-display text-lg font-bold transition-colors ${!useCustom && pick === o.lookup_key ? "border-[#F472B6] bg-[#F472B6]/15 text-[#F9A8D4]" : "border-[#1E3A57] hover:border-[#F472B6]"}`}>£{o.amount / 100}</button>))}
        </div>
        <label className="mt-3 flex items-center gap-2 rounded-2xl border border-[#1E3A57] px-3 focus-within:border-[#F472B6]">
          <span className="text-[#8BA2B9]">£</span>
          <input data-testid="donate-custom" inputMode="numeric" value={custom} onChange={(e) => setCustom(e.target.value.replace(/\D/g, "").slice(0, 3))} placeholder="other amount (1 to 500)"
            className="min-h-11 w-full bg-transparent text-sm outline-none" />
        </label>
        <div className="mt-3 grid grid-cols-[1fr_auto] items-center gap-3">
          <input data-testid="donate-first-name" value={first} maxLength={20} onChange={(e) => setFirst(e.target.value)} placeholder="first name (optional)"
            className="min-h-11 rounded-2xl border border-[#1E3A57] bg-transparent px-3 text-sm outline-none focus:border-[#F472B6]" />
          <label className="flex items-center gap-1.5 text-xs text-[#C9DCEC]"><input type="checkbox" data-testid="donate-show-name" checked={show} onChange={(e) => setShow(e.target.checked)} /> thank me on the supporters list</label>
        </div>
        <button data-testid="donate-submit" disabled={!valid || busy} onClick={go}
          className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#F472B6] font-semibold text-[#070F18] transition-opacity disabled:opacity-40">
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Heart size={16} />} donate {useCustom ? (valid ? `£${pounds}` : "") : `£${(opts.find((o) => o.lookup_key === pick)?.amount || 0) / 100}`}
        </button>
        {err && <p data-testid="donate-error" className="mt-3 text-sm text-[#FCA5A5]">{err}</p>}
        <SupportersWall compact />
        <p className="mt-3 text-center text-[11px] text-[#577390]">secure card payment by Stripe · a one-off gift, nothing recurring</p>
      </div>
    </div>, document.body);
}

export function DonateButton() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  if (nudeMode()) return null;
  const onMap = pathname === "/map";
  return (
    <>
      <button data-testid="global-donate-btn" onClick={() => setOpen(true)}
        className={`fixed z-[1001] flex items-center gap-1.5 rounded-full border border-[#F472B6]/50 bg-[#0B1724]/90 px-3 py-2 font-mono text-[11px] text-[#F9A8D4] shadow-[0_4px_20px_rgba(0,0,0,0.4)] backdrop-blur-md transition-colors hover:border-[#F472B6] hover:text-white ${onMap ? "bottom-[4.75rem] right-20 max-sm:hidden" : "bottom-4 left-[9.5rem] max-md:bottom-20"}`}>
        <Heart size={13} /> keep the sewage tracker free
      </button>
      {open && <DonateDialog onClose={() => setOpen(false)} />}
    </>
  );
}

export function SupportersWall({ compact = false, className = "" }: { compact?: boolean; className?: string }) {
  const [d, setD] = useState<{ items: { name: string }[]; count: number } | null>(null);
  useEffect(() => { api<{ items: { name: string }[]; count: number }>("/supporters").then(setD).catch(() => {}); }, []);
  if (!d || !d.items.length) return null;
  const names = d.items.slice(0, compact ? 12 : 60);
  return (
    <section data-testid={compact ? "supporters-compact" : "supporters-wall"} className={compact ? "mt-4 border-t border-[#1E3A57] pt-3" : `${className} rounded-3xl border border-[#F472B6]/40 bg-[#1A0B16]/60 p-4 backdrop-blur-md`}>
      <h2 className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#F9A8D4]"><Heart size={12} /> who keeps Tide free</h2>
      <p className="mt-2 text-sm leading-relaxed text-[#E6F0F8]">{names.map((n) => n.name).join(" · ")}{d.count > names.length ? ` and ${d.count - names.length} more` : ""}</p>
      {!compact && <p className="mt-1 text-[11px] text-[#8BA2B9]">thank you to everyone who keeps the sewage tracker free</p>}
    </section>
  );
}
