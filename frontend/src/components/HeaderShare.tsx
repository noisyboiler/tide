import { useLocation } from "react-router-dom";
import { Facebook, Link2, Linkedin, Mail, MessageCircle, Share2, Twitter } from "lucide-react";
import { toast } from "sonner";
import { track } from "../lib/track";

const enc = encodeURIComponent;
const Letter = ({ c }: { c: string }) => <span className="font-mono text-[12px] font-bold leading-none">{c}</span>;
const pageInfo = () => {
  const beach = window.location.pathname.match(/^\/beach\/([^/]+)$/);
  return { url: beach ? `${window.location.origin}/api/share/beach/${beach[1]}` : window.location.href.split("#")[0], text: document.title || "Tide: beaches, tides and sewage alerts" };
};
const TARGETS = [
  { id: "whatsapp", label: "WhatsApp", icon: <MessageCircle size={14} />, href: (u: string, t: string) => `https://wa.me/?text=${enc(`${t} ${u}`)}` },
  { id: "x", label: "X", icon: <Twitter size={14} />, href: (u: string, t: string) => `https://twitter.com/intent/tweet?text=${enc(t)}&url=${enc(u)}` },
  { id: "facebook", label: "Facebook", icon: <Facebook size={14} />, href: (u: string) => `https://www.facebook.com/sharer/sharer.php?u=${enc(u)}` },
  { id: "bluesky", label: "Bluesky", icon: <Letter c="b" />, href: (u: string, t: string) => `https://bsky.app/intent/compose?text=${enc(`${t} ${u}`)}` },
  { id: "reddit", label: "Reddit", icon: <Letter c="r" />, href: (u: string, t: string) => `https://www.reddit.com/submit?url=${enc(u)}&title=${enc(t)}` },
  { id: "linkedin", label: "LinkedIn", icon: <Linkedin size={14} />, href: (u: string) => `https://www.linkedin.com/sharing/share-offsite/?url=${enc(u)}` },
  { id: "email", label: "Email", icon: <Mail size={14} />, href: (u: string, t: string) => `mailto:?subject=${enc(t)}&body=${enc(u)}` },
];
const btn = "flex h-8 w-8 items-center justify-center rounded-full border border-[#1E3A57] bg-[#0B1724]/90 text-[#C9DCEC] backdrop-blur-md transition-[background-color,color,transform] hover:-translate-y-0.5 hover:bg-[#22D3EE] hover:text-[#070F18]";

export function MobileShare({ className = "" }: { className?: string }) {
  const share = async () => {
    const { url, text } = pageInfo();
    if (navigator.share) {
      try { await navigator.share({ title: text, url }); track("share_page", { method: "native" }); } catch { /* closed */ }
      return;
    }
    await navigator.clipboard.writeText(url);
    toast.success("link copied");
  };
  return <button data-testid="header-share-mobile" onClick={share} aria-label="Share this page" className={`${btn} h-10 w-10 shrink-0 xl:hidden ${className}`}><Share2 size={16} /></button>;
}

export function HeaderShare({ searchPages }: { searchPages: string[] }) {
  const { pathname } = useLocation();
  const copy = async () => { await navigator.clipboard.writeText(pageInfo().url); toast.success("link copied"); track("share_page", { method: "copy" }); };
  return (
    <>
      <div data-testid="header-share" className="fixed right-4 top-6 z-40 hidden items-center gap-1.5 xl:flex">
        <span className="mr-1 font-mono text-[10px] uppercase tracking-widest text-[#8BA2B9]">share</span>
        {TARGETS.map((t) => (
          <a key={t.id} data-testid={`header-share-${t.id}`} href="#" title={`Share on ${t.label}`} aria-label={`Share on ${t.label}`} className={btn}
            onClick={(e) => { const { url, text } = pageInfo(); e.currentTarget.href = t.href(url, text); track("share_page", { method: t.id }); }}
            target="_blank" rel="noopener noreferrer">{t.icon}</a>
        ))}
        <button data-testid="header-share-copy" onClick={copy} title="Copy link" aria-label="Copy link" className={btn}><Link2 size={14} /></button>
      </div>
      {!searchPages.some((p) => pathname.startsWith(p)) && <MobileShare className="fixed right-3 top-5 z-40" />}
    </>
  );
}
