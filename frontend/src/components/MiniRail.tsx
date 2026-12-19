import { SeaSoundsToggle } from "./SeaSounds";
import { InstallApp } from "./InstallApp";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Instagram, LogOut, PenLine } from "lucide-react";
import { useAuth } from "../lib/auth";
import { api, FeedItem, FeedPage, mediaUrl } from "../lib/api";
import { Avatar } from "./Avatar";
import { Logo } from "./Logo";
import { ShowHiddenLink } from "./Dismissible";

interface NavItem { to: string; label: string; icon: React.ComponentType<{ size?: number; className?: string }>; id: string; active: boolean }

export function MiniRail({ nav, onCompose, onInstagram, onOpen, unread }: { nav: NavItem[]; onCompose: () => void; onInstagram: () => void; onOpen: () => void; unread: number }) {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [items, setItems] = useState<FeedItem[] | null>(null);

  useEffect(() => {
    const load = () => !document.hidden && api<FeedPage>("/feed?tab=open").then((p) => setItems(p.items.slice(0, 15))).catch(() => {});
    load();
    const t = setInterval(load, 20000);
    return () => clearInterval(t);
  }, []);

  const go = (to: string) => {
    onOpen();
    navigate(to);
  };

  return (
    <div data-testid="mini-rail" className="sticky top-0 flex h-screen w-[10vw] min-w-[150px] flex-col gap-3 px-2.5 pb-4 pt-8">
      <Link to="/home" data-testid="mini-logo" className="flex justify-center"><Logo withText={false} size={28} /></Link>
      <div className="grid grid-cols-4 justify-items-center gap-1 border-b border-[#1E3A57]/60 pb-3">
        {nav.map(({ to, label, icon: Icon, id, active }) => (
          <button key={id} onClick={() => go(to)} data-testid={`mini-${id}`} aria-label={label} title={label}
            className={`relative rounded-full p-1.5 transition-colors hover:bg-[#102235] ${active ? "text-[#38BDF8]" : "text-[#C9DCEC]"}`}>
            <Icon size={17} />
            {id === "nav-notifications" && unread > 0 && <span className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-[#FF6B6B]" data-testid="mini-unread-dot" />}
          </button>
        ))}
        <button onClick={onInstagram} data-testid="mini-instagram-btn" aria-label="Instagram" title="Instagram"
          className="rounded-full p-1.5 text-[#C9DCEC] transition-colors hover:bg-[#102235] hover:text-[#F472B6]"><Instagram size={17} /></button>
        <button onClick={onCompose} data-testid="mini-compose-btn" aria-label="Cast wave" title="Cast wave"
          className="rounded-full bg-gradient-to-r from-[#FF6B6B] to-[#FF8E72] p-1.5 text-white transition-transform hover:scale-110"><PenLine size={15} /></button>
      </div>
      <p className="px-1 font-mono text-[9px] uppercase tracking-[0.2em] text-[#577390]">open sea</p>
      <div data-testid="mini-feed" className="-mx-1 flex-1 space-y-1 overflow-y-auto px-1">
        {items?.map(({ id, wave }) => (
          <button key={id} onClick={() => go(`/wave/${wave.wave_id}`)} data-testid={`mini-wave-${wave.wave_id}`}
            className="tide-rise block w-full rounded-lg p-2 text-left transition-colors hover:bg-[#102235]/80">
            <span className="flex items-center gap-1.5">
              <Avatar user={wave.author} className="h-5 w-5 shrink-0 text-[8px]" />
              <span className="truncate text-[11px] font-semibold">{wave.author.name}</span>
            </span>
            <span className="mt-1 line-clamp-3 block break-words text-[11px] leading-snug text-[#C9DCEC]">{wave.text}</span>
            {wave.image && <img src={mediaUrl(wave.image)} alt="" loading="lazy" className="mt-1.5 h-14 w-full rounded-md object-cover" />}
          </button>
        ))}
        {items?.length === 0 && <p className="px-1 text-[11px] text-[#577390]">the sea is calm</p>}
      </div>
      <ShowHiddenLink className="px-1.5 text-left text-[11px] text-[#7DD3FC] hover:underline" />
      <button data-testid="mini-logout-btn" onClick={logout} aria-label="Sign out"
        className="flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-[11px] text-[#8BA2B9] transition-colors hover:bg-[#102235] hover:text-[#FF6B6B]">
        <LogOut size={13} /> sign out
      </button>
      <SeaSoundsToggle className="px-1 font-mono text-[9px] text-[#577390]/70 transition-colors hover:text-[#C9DCEC]" />
      <InstallApp className="px-1 font-mono text-[9px] text-[#577390]/70 transition-colors hover:text-[#C9DCEC]" />
    </div>
  );
}
