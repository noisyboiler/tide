import { useEffect, useRef, useState } from "react";
import { Link2, Share2 } from "lucide-react";
import { toast } from "sonner";
import { track } from "../lib/track";

export function ShareBeachButton({ name, area, slug }: { name: string; area: string; slug: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const url = `${window.location.origin}/api/share/beach/${slug}`;
  const text = `Tide times and the best time to swim at ${name}${area ? `, ${area.split(",")[0]}` : ""}`;
  const enc = encodeURIComponent;
  const sent = (method: string) => { track("share_beach_page", { beach_name: name, beach_slug: slug, method }); setOpen(false); };
  const targets = [
    { id: "whatsapp", label: "WhatsApp", href: `https://wa.me/?text=${enc(`${text} ${url}`)}` },
    { id: "x", label: "X / Twitter", href: `https://twitter.com/intent/tweet?text=${enc(text)}&url=${enc(url)}` },
    { id: "facebook", label: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${enc(url)}` },
    { id: "email", label: "Email", href: `mailto:?subject=${enc(`${name} tide times`)}&body=${enc(`${text}\n${url}`)}` },
  ];
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const share = async () => {
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
      try { await navigator.share({ title: `${name} tide times · Tide`, text, url }); sent("native"); } catch { /* closed */ }
      return;
    }
    setOpen(!open);
  };
  const copy = async () => {
    await navigator.clipboard.writeText(url).catch(() => {});
    toast.success("Beach link copied");
    sent("copy_link");
  };
  return (
    <div ref={box} className="relative">
      <button data-testid="beach-page-share-btn" onClick={share} aria-label={`Share ${name}`}
        className="tide-btn flex items-center gap-2 rounded-full border border-[#7DD3FC]/40 bg-[#070F18]/60 px-5 py-2.5 text-sm font-semibold text-[#E0F2FE] backdrop-blur-md transition-colors hover:bg-[#070F18]/85">
        <Share2 size={15} className="text-[#7DD3FC]" /> share
      </button>
      {open && (
        <div data-testid="beach-share-menu" className="tide-rise absolute right-0 top-full z-30 mt-2 w-44 overflow-hidden rounded-xl border border-[#1E3A57] bg-[#0B1724] shadow-xl">
          {targets.map((t) => (
            <a key={t.id} data-testid={`beach-share-${t.id}`} href={t.href} target="_blank" rel="noreferrer" onClick={() => sent(t.id)}
              className="block px-3 py-2 text-sm hover:bg-[#102235]">{t.label}</a>
          ))}
          <button data-testid="beach-share-copy" onClick={copy} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-[#102235]">
            <Link2 size={14} /> Copy link
          </button>
        </div>
      )}
    </div>
  );
}
