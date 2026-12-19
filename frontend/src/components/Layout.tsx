import { ReactNode, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import * as Dialog from "@radix-ui/react-dialog";
import { toast } from "sonner";
import { Anchor, Bell, ChevronLeft, ChevronRight, Compass, Gem, Globe2, Instagram, LogOut, PenLine, User as UserIcon, Waves, X } from "lucide-react";
import { InstagramDialog } from "./InstagramDialog";
import { useAuth } from "../lib/auth";
import { api, NEW_WAVE_EVENT, NOTIFS_READ_EVENT, Wave } from "../lib/api";
import { Logo } from "./Logo";
import { Avatar } from "./Avatar";
import { Composer } from "./Composer";
import { RightSidebar } from "./RightSidebar";
import { SceneryBackdrop } from "./SceneryBackdrop";
import { MiniRail } from "./MiniRail";
import { LeftFeeder } from "./LeftFeeder";
import { LeftLinks } from "./LeftLinks";
import { Dismissible } from "./Dismissible";

function Badge({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <span data-testid="notifications-unread-badge" className="absolute -right-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#FF6B6B] px-1 font-mono text-[10px] font-bold text-white shadow-[0_0_10px_rgba(255,107,107,0.6)]">
      {n > 99 ? "99+" : n}
    </span>
  );
}

function useNav() {
  const { user } = useAuth();
  const { pathname, search } = useLocation();
  const harbor = pathname === "/home" && search.includes("tab=harbor");
  return [
    { to: "/home", label: "Open Sea", icon: Waves, id: "nav-open-sea", active: pathname === "/home" && !harbor },
    { to: "/home?tab=harbor", label: "My Harbor", icon: Anchor, id: "nav-my-harbor", active: harbor },
    { to: "/search", label: "Explore", icon: Compass, id: "nav-explore", active: pathname === "/search" },
    { to: "/notifications", label: "Notifications", icon: Bell, id: "nav-notifications", active: pathname === "/notifications" },
    { to: "/treasure", label: "Treasure Chest", icon: Gem, id: "nav-treasure", active: pathname === "/treasure" },
    { to: "/map", label: "Coastal Map", icon: Globe2, id: "nav-coast-map", active: false },
    { to: `/u/${user?.handle}`, label: "Profile", icon: UserIcon, id: "nav-profile", active: pathname === `/u/${user?.handle}` },
  ];
}

function ComposeDialog({ open, setOpen }: { open: boolean; setOpen: (v: boolean) => void }) {
  const navigate = useNavigate();
  const posted = (w: Wave) => {
    setOpen(false);
    window.dispatchEvent(new CustomEvent<Wave>(NEW_WAVE_EVENT, { detail: w }));
    navigate("/home");
  };
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[#020812]/75 backdrop-blur-sm tide-fade" />
        <Dialog.Content className="fixed left-1/2 top-[12vh] z-50 w-[94vw] max-w-xl -translate-x-1/2 overflow-hidden rounded-2xl border border-[#1E3A57] bg-[#0B1724] tide-pop" data-testid="compose-dialog">
          <div className="flex items-center justify-between px-4 pt-3">
            <Dialog.Title className="font-display text-lg font-semibold">Cast a wave</Dialog.Title>
            <Dialog.Close data-testid="compose-dialog-close-btn" className="rounded-full p-1.5 hover:bg-[#102235]" aria-label="Close"><X size={18} /></Dialog.Close>
          </div>
          <Dialog.Description className="sr-only">Write a new wave</Dialog.Description>
          <Composer autoFocus onPosted={posted} testPrefix="dialog-compose" />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function LeftNav({ onCompose, onInstagram, unread }: { onCompose: () => void; onInstagram: () => void; unread: number }) {
  const { user, logout } = useAuth();
  const nav = useNav();
  return (
    <header className="sticky top-0 z-40 hidden h-screen w-20 shrink-0 flex-col justify-between border-r border-[#1E3A57]/60 px-2 py-4 sm:flex min-[1800px]:w-64 min-[1800px]:px-4">
      <div className="flex flex-col gap-1">
        <Link to="/home" className="mb-4 px-3 py-2" data-testid="nav-logo"><span className="min-[1800px]:hidden"><Logo withText={false} /></span><span className="hidden min-[1800px]:inline"><Logo /></span></Link>
        {nav.map(({ to, label, icon: Icon, id, active }) => (
          <Link key={id} to={to} data-testid={id} aria-label={label} className={`group flex items-center gap-4 rounded-full px-3 py-3 text-lg transition-colors hover:bg-[#102235] ${active ? "font-bold text-[#F0F9FF]" : "text-[#C9DCEC]"}`}>
            <span className="relative">
              <Icon size={24} className={`transition-transform group-hover:-translate-y-0.5 ${active ? "text-[#38BDF8]" : ""}`} strokeWidth={active ? 2.4 : 1.8} />
              {id === "nav-notifications" && <Badge n={unread} />}
            </span>
            <span className="hidden min-[1800px]:inline">{label}</span>
          </Link>
        ))}
        <button data-testid="nav-instagram-btn" onClick={onInstagram} aria-label="Instagram" className="group flex items-center gap-4 rounded-full px-3 py-3 text-lg text-[#C9DCEC] transition-colors hover:bg-[#102235]">
          <Instagram size={24} strokeWidth={1.8} className="transition-transform group-hover:-translate-y-0.5" />
          <span className="hidden min-[1800px]:inline">Instagram</span>
        </button>
        <button data-testid="nav-cast-wave-btn" onClick={onCompose} className="tide-btn mt-4 flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#FF6B6B] to-[#FF8E72] p-3 font-bold text-white hover:shadow-[0_0_24px_rgba(255,107,107,0.45)] min-[1800px]:px-4">
          <PenLine size={20} /><span className="hidden min-[1800px]:inline">Cast Wave</span>
        </button>
      </div>
      {user && (
        <div className="flex items-center gap-3 rounded-full p-2 min-[1800px]:rounded-2xl min-[1800px]:border min-[1800px]:border-[#1E3A57]/60">
          <Link to={`/u/${user.handle}`} data-testid="nav-user-bubble"><Avatar user={user} className="w-10 h-10" /></Link>
          <div className="hidden min-w-0 flex-1 min-[1800px]:block">
            <p className="truncate text-sm font-semibold">{user.name}</p>
            <p className="truncate text-xs text-[#8BA2B9]">@{user.handle}</p>
          </div>
          <button data-testid="logout-btn" onClick={logout} aria-label="Sign out" title="Sign out" className="hidden rounded-full p-2 text-[#8BA2B9] hover:bg-[#102235] hover:text-[#FF6B6B] min-[1800px]:block"><LogOut size={18} /></button>
        </div>
      )}
      {user && (
        <button data-testid="logout-btn-compact" onClick={logout} aria-label="Sign out" title="Sign out" className="mx-auto mt-2 rounded-full p-3 text-[#8BA2B9] hover:bg-[#102235] hover:text-[#FF6B6B] min-[1800px]:hidden"><LogOut size={20} /></button>
      )}
    </header>
  );
}

function MobileChrome({ onCompose, onInstagram, unread }: { onCompose: () => void; onInstagram: () => void; unread: number }) {
  const { user, logout } = useAuth();
  const nav = useNav();
  return (
    <>
      <div className="sticky top-0 z-40 flex items-center justify-between border-b border-[#1E3A57]/80 bg-[#0B1724]/90 px-4 py-3 backdrop-blur-lg sm:hidden">
        {user && <Link to={`/u/${user.handle}`}><Avatar user={user} className="w-8 h-8" /></Link>}
        <Logo size={26} />
        <div className="flex items-center gap-1">
          <button data-testid="mobile-instagram-btn" onClick={onInstagram} aria-label="My Instagram" className="p-1 text-[#8BA2B9]"><Instagram size={19} /></button>
          <button data-testid="mobile-logout-btn" onClick={logout} aria-label="Sign out" className="p-1 text-[#8BA2B9]"><LogOut size={18} /></button>
        </div>
      </div>
      <nav className="fixed bottom-0 left-0 right-0 z-50 flex items-center justify-around border-t border-[#1E3A57] bg-[#070F18]/95 px-3 py-2.5 backdrop-blur-xl sm:hidden">
        {nav.map(({ to, icon: Icon, id, active, label }) => (
          <Link key={id} to={to} data-testid={`mobile-${id}`} aria-label={label} className={`rounded-full p-2 ${active ? "text-[#38BDF8]" : "text-[#8BA2B9]"}`}><span className="relative block"><Icon size={24} />{id === "nav-notifications" && <Badge n={unread} />}</span></Link>
        ))}
      </nav>
      <button data-testid="mobile-compose-fab" onClick={onCompose} aria-label="Cast wave" className="fixed bottom-20 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-tr from-[#FF6B6B] to-[#FF8E72] text-white shadow-lg shadow-[#FF6B6B]/30 transition-transform active:scale-95 sm:hidden">
        <PenLine size={22} />
      </button>
    </>
  );
}

export default function Layout({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [igOpen, setIgOpen] = useState(false);
  const [params, setParams] = useSearchParams();
  const igResult = params.get("instagram");
  const { pathname } = useLocation();
  const [unread, setUnread] = useState(0);
  const nav = useNav();
  const [calm, setCalm] = useState(false);
  useEffect(() => {
    if (!calm) return;
    const wake = () => setCalm(false);
    const events = ["mousemove", "keydown", "touchstart", "wheel"];
    const t = setTimeout(() => events.forEach((e) => window.addEventListener(e, wake, { once: true })), 700);
    return () => {
      clearTimeout(t);
      events.forEach((e) => window.removeEventListener(e, wake));
    };
  }, [calm]);
  useEffect(() => {
    if (calm) return;
    let t = setTimeout(() => !document.hidden && setCalm(true), 60000);
    const reset = () => {
      clearTimeout(t);
      t = setTimeout(() => !document.hidden && setCalm(true), 60000);
    };
    const events = ["mousemove", "keydown", "touchstart", "wheel", "scroll"];
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    return () => {
      clearTimeout(t);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [calm]);
  const [full, setFullState] = useState(() => localStorage.getItem("tide:panel-full") === "1");
  const setFull = (v: boolean) => {
    localStorage.setItem("tide:panel-full", v ? "1" : "0");
    setFullState(v);
  };

  useEffect(() => {
    const load = () => api<{ count: number }>("/notifications/unread_count").then((r) => setUnread(r.count)).catch(() => {});
    load();
    const t = setInterval(load, 30000);
    const cleared = () => setUnread(0);
    window.addEventListener(NOTIFS_READ_EVENT, cleared);
    return () => {
      clearInterval(t);
      window.removeEventListener(NOTIFS_READ_EVENT, cleared);
    };
  }, [pathname]);

  useEffect(() => {
    if (!igResult) return;
    if (igResult === "connected") toast.success("Instagram connected");
    else toast.error(igResult === "denied" ? "Instagram connection was cancelled" : "Couldn't connect Instagram. Please try again.");
    setIgOpen(true);
    params.delete("instagram");
    setParams(params, { replace: true });
  }, [igResult, params, setParams]);

  return (
    <div className="relative min-h-screen text-[#F0F9FF]" data-calm={calm} data-testid="app-shell">
      <SceneryBackdrop calm={calm} onCalm={() => setCalm(true)} />
      <div data-testid="left-column" className="calm-hide fixed left-6 top-36 z-10 hidden w-64 space-y-3 lg:block">
        <Dismissible id="left-links" label="the quick links"><LeftLinks onOpen={() => setFull(true)} /></Dismissible>
        <Dismissible id="left-feeder" label="latest waves"><LeftFeeder onOpen={() => setFull(true)} /></Dismissible>
      </div>
      <div data-testid="social-panel" data-full={full} className="calm-hide relative z-10 ml-auto flex min-h-screen w-full bg-[#070F18]/80 shadow-[-30px_0_60px_rgba(2,8,18,0.45)] backdrop-blur-md sm:w-fit sm:border-l sm:border-[#1E3A57]/50">
        <div className="absolute inset-y-0 left-0 hidden w-7 -translate-x-full sm:block">
          <button data-testid="panel-toggle-btn" onClick={() => setFull(!full)} aria-label={full ? "Shrink the feed" : "Open the full feed"} title={full ? "shrink the feed" : "open the full feed"}
            className="sticky top-[46vh] flex h-16 w-7 items-center justify-center rounded-l-xl border border-r-0 border-[#1E3A57]/60 bg-[#070F18]/75 text-[#7DD3FC] backdrop-blur-md transition-colors hover:bg-[#102235]">
            {full ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>
        {!full && (
          <div className="hidden sm:block">
            <MiniRail nav={nav} onCompose={() => setOpen(true)} onInstagram={() => setIgOpen(true)} onOpen={() => setFull(true)} unread={unread} />
          </div>
        )}
        <div className={`flex w-full ${full ? "" : "sm:hidden"}`}>
          <LeftNav onCompose={() => setOpen(true)} onInstagram={() => setIgOpen(true)} unread={unread} />
          <main className="min-h-screen min-w-0 flex-1 border-r sm:w-[480px] sm:flex-none border-[#1E3A57]/60 pb-24 sm:pb-8">
            <MobileChrome onCompose={() => setOpen(true)} onInstagram={() => setIgOpen(true)} unread={unread} />
            {children}
          </main>
          <RightSidebar />
        </div>
      </div>
      <ComposeDialog open={open} setOpen={setOpen} />
      <InstagramDialog open={igOpen} setOpen={setIgOpen} />
    </div>
  );
}
