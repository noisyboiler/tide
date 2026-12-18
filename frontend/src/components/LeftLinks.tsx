import { Link, useLocation } from "react-router-dom";
import { Anchor, Repeat2, Shell, Waves } from "lucide-react";

const LINKS = [
  { to: "/home", icon: Waves, title: "waves", text: "the open sea", id: "waves" },
  { to: "/shells", icon: Shell, title: "shells", text: "waves you've collected", id: "shells" },
  { to: "/ripples", icon: Repeat2, title: "ripples", text: "waves you've passed along", id: "ripples" },
  { to: "/home?tab=harbor", icon: Anchor, title: "my harbor", text: "sailors you follow", id: "my-harbor" },
];

export function LeftLinks({ onOpen }: { onOpen: () => void }) {
  const { pathname, search } = useLocation();
  const here = pathname + search;
  return (
    <nav data-testid="left-links" aria-label="Your sea" className="grid grid-cols-2 gap-1 rounded-2xl bg-[#070F18]/35 p-2 opacity-80 backdrop-blur-sm transition-opacity duration-500 hover:opacity-100">
      {LINKS.map(({ to, icon: Icon, title, text, id }) => {
        const active = here === to || (to === "/home" && here === "/home?tab=open");
        return (
          <Link key={id} to={to} onClick={onOpen} data-testid={`left-link-${id}`}
            className={`group rounded-xl px-2.5 py-2 transition-colors hover:bg-[#102235]/70 [text-shadow:0_1px_8px_rgba(0,0,0,0.85)] ${active ? "bg-[#102235]/60" : ""}`}>
            <Icon size={16} className={`transition-transform group-hover:-translate-y-0.5 ${active ? "text-[#38BDF8]" : "text-[#7DD3FC]"}`} />
            <span className="mt-1 block text-xs font-semibold text-white/90">{title}</span>
            <span className="block truncate text-[10px] text-white/60">{text}</span>
          </Link>
        );
      })}
    </nav>
  );
}
