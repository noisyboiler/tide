import { useEffect, useState } from "react";
import { Check, Eye, EyeOff } from "lucide-react";
import { api } from "../lib/api";
import { ownerToken } from "../lib/owner";

interface Pic { url: string; title: string; artist?: string | null }
type Group = "bonus" | "skinny";

function Grid({ group, pics, picked, toggle }: { group: Group; pics: Pic[]; picked: Set<string>; toggle: (u: string) => void }) {
  return (
    <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
      {pics.map((p, i) => {
        const on = picked.has(p.url);
        return (
          <button key={p.url} type="button" data-testid={`owner-review-${group}-${i}`} aria-pressed={on} onClick={() => toggle(p.url)} title={p.title}
            className={`relative overflow-hidden rounded-lg border-2 transition-[border-color,opacity] ${on ? "border-[#F87171] opacity-60" : "border-transparent hover:border-[#38BDF8]/60"}`}>
            <img src={p.url} alt={p.title} loading="lazy" className="aspect-square w-full object-cover" />
            {on && <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#F87171] text-[#070F18]"><Check className="h-3 w-3" /></span>}
          </button>
        );
      })}
    </div>
  );
}

export function OwnerPhotoReview() {
  const [bonus, setBonus] = useState<Pic[] | null>(null);
  const [skinny, setSkinny] = useState<Pic[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState("");
  const [show, setShow] = useState(false);
  const load = () => {
    api<{ photos: Pic[] }>("/naturist-bonus").then((r) => setBonus(r.photos)).catch(() => setBonus([]));
    api<{ photos: Pic[] }>("/skinny-dips").then((r) => setSkinny(r.photos)).catch(() => setSkinny([]));
  };
  useEffect(load, []);
  const toggle = (u: string) => setPicked((s) => { const n = new Set(s); n.has(u) ? n.delete(u) : n.add(u); return n; });
  const hide = () => api<{ hidden: number }>("/naturist-bonus/hide-many", { method: "POST", json: { token: ownerToken(), urls: [...picked] } })
    .then((r) => { setMsg(`${r.hidden} photo${r.hidden === 1 ? "" : "s"} hidden for good`); setPicked(new Set()); load(); })
    .catch(() => setMsg("couldn't hide those · try again"));
  return (
    <section data-testid="owner-review" className="mt-10">
      <h2 className="font-display text-2xl font-bold">photo review</h2>
      <p className="mt-1 text-sm text-[#8BA2B9]">photos stay hidden until you tap show photos. tap every photo you don't want, then hide them all at once. hidden photos never come back.</p>
      <div className="sticky top-2 z-10 mt-4 flex items-center gap-3 rounded-full bg-[#0B1724]/95 p-2 backdrop-blur">
        <button type="button" data-testid="owner-review-hide" disabled={!picked.size} onClick={hide}
          className="rounded-full bg-[#F87171] px-4 py-2 font-mono text-[11px] font-semibold text-[#070F18] transition-opacity disabled:opacity-40">hide {picked.size || ""} selected</button>
        {picked.size > 0 && <button type="button" data-testid="owner-review-clear" onClick={() => setPicked(new Set())} className="font-mono text-[11px] text-[#8BA2B9] hover:text-white">clear</button>}
        <button type="button" data-testid="owner-review-show" aria-pressed={show} onClick={() => setShow((v) => !v)}
          className="flex items-center gap-1 rounded-full border border-[#1E3A57] px-3 py-2 font-mono text-[11px] text-[#C9DCEC] hover:border-[#38BDF8]">
          {show ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />} {show ? "hide photos" : "show photos · nudity"}
        </button>
        {msg && <span data-testid="owner-review-msg" className="font-mono text-[11px] text-[#86EFAC]">{msg}</span>}
      </div>
      {([["bonus", "bonus gallery", bonus], ["skinny", "skinny-dipping", skinny]] as const).map(([g, label, pics]) => (
        <div key={g} className="mt-6">
          <h3 data-testid={`owner-review-${g}-count`} className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#FDBA74]">{label} · {pics ? pics.length : "…"} photos</h3>
          {pics && show && <Grid group={g} pics={pics} picked={picked} toggle={toggle} />}
        </div>
      ))}
    </section>
  );
}
