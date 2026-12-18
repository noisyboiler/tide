import { useState } from "react";
import { Link2, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Wave } from "../lib/api";

export function ShareMenu({ wave }: { wave: Wave }) {
  const [open, setOpen] = useState(false);
  const url = `${window.location.origin}/wave/${wave.wave_id}`;
  const text = `${wave.text.slice(0, 200)} — via Tide`;
  const enc = encodeURIComponent;
  const targets = [
    { id: "x", label: "X / Twitter", href: `https://twitter.com/intent/tweet?text=${enc(text)}&url=${enc(url)}` },
    { id: "facebook", label: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${enc(url)}` },
    { id: "whatsapp", label: "WhatsApp", href: `https://wa.me/?text=${enc(`${text} ${url}`)}` },
    { id: "linkedin", label: "LinkedIn", href: `https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}` },
  ];
  const copy = async () => {
    await navigator.clipboard.writeText(url).catch(() => {});
    toast.success("Link copied");
    setOpen(false);
  };
  return (
    <div className="relative" onClick={(e) => e.stopPropagation()}>
      <button data-testid="share-action-btn" aria-label="Share this wave" onClick={() => setOpen(!open)}
        className={`group/a flex items-center text-xs transition hover:text-[#38BDF8] ${open ? "text-[#38BDF8]" : ""}`}>
        <span className="rounded-full p-2 group-hover/a:bg-[#38BDF8]/10"><Share2 size={17} /></span>
      </button>
      {open && (
        <div data-testid="share-menu" className="tide-rise absolute bottom-full right-0 z-30 mb-1 w-44 overflow-hidden rounded-xl border border-[#1E3A57] bg-[#0B1724] shadow-xl">
          {targets.map((t) => (
            <a key={t.id} data-testid={`share-${t.id}`} href={t.href} target="_blank" rel="noreferrer" onClick={() => setOpen(false)}
              className="block px-3 py-2 text-sm hover:bg-[#102235]">{t.label}</a>
          ))}
          <button data-testid="share-copy-link" onClick={copy} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-[#102235]">
            <Link2 size={14} /> Copy link
          </button>
        </div>
      )}
    </div>
  );
}
