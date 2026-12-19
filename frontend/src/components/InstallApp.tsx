import { useEffect, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { MoreVertical, Share, Smartphone, SquarePlus, X } from "lucide-react";
import { track } from "../lib/track";

interface PromptEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

let deferred: PromptEvent | null = null;
const subs = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e as PromptEvent; subs.forEach((f) => f()); });
  window.addEventListener("appinstalled", () => { deferred = null; track("app_installed"); subs.forEach((f) => f()); });
}

const standalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export function InstallApp({ pill = false, className = "" }: { pill?: boolean; className?: string }) {
  const [, tick] = useState(0);
  const [open, setOpen] = useState(false);
  useEffect(() => { const f = () => tick((x) => x + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  if (standalone()) return null;
  const go = async () => {
    track("app_install_click", { native_prompt: !!deferred });
    if (deferred) {
      await deferred.prompt();
      await deferred.userChoice;
      deferred = null;
      tick((x) => x + 1);
    } else setOpen(true);
  };
  const ios = isIos();
  const btn = pill
    ? "tide-btn flex h-12 items-center gap-2 rounded-full border border-[#7DD3FC]/30 bg-[#070F18]/55 px-4 text-xs font-semibold text-[#E0F2FE] backdrop-blur-md transition-colors hover:bg-[#070F18]/80"
    : "inline-flex items-center gap-1 hover:text-[#F0F9FF]";
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button data-testid={pill ? "install-app-btn" : "install-app-link"} onClick={(e) => { e.preventDefault(); go(); }} aria-label="Get the Tide app on your phone" className={`${btn} ${className}`}>
          <Smartphone size={pill ? 15 : 10} className="text-[#7DD3FC]" /> get the app
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content side="top" align="start" sideOffset={10} data-testid="install-app-help"
          className="tide-rise z-[1200] w-72 rounded-2xl border border-[#1E3A57] bg-[#0B1724] p-4 text-sm text-[#C9DCEC] shadow-2xl backdrop-blur-xl">
          <div className="flex items-start justify-between gap-2">
            <p className="font-display text-base font-semibold text-[#F0F9FF]">Tide on your home screen</p>
            <Popover.Close data-testid="install-app-close" aria-label="Close" className="rounded-full p-1 hover:bg-[#070F18]"><X size={14} /></Popover.Close>
          </div>
          <ol className="mt-3 space-y-2">
            {ios ? (
              <>
                <li className="flex items-center gap-2"><Share size={15} className="shrink-0 text-[#7DD3FC]" /> tap Share in Safari's toolbar</li>
                <li className="flex items-center gap-2"><SquarePlus size={15} className="shrink-0 text-[#7DD3FC]" /> choose "Add to Home Screen"</li>
              </>
            ) : (
              <>
                <li className="flex items-center gap-2"><MoreVertical size={15} className="shrink-0 text-[#7DD3FC]" /> open your browser menu</li>
                <li className="flex items-center gap-2"><SquarePlus size={15} className="shrink-0 text-[#7DD3FC]" /> choose "Install app" or "Add to Home screen"</li>
              </>
            )}
          </ol>
          <p className="mt-3 text-[11px] text-[#8BA2B9]">Tide then opens full screen with its own icon, like any other app. on a computer, look for the install icon in the address bar</p>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
