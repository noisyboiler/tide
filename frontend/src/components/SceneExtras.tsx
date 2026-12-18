import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Share2, Sun, X } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg, mediaUrl, NEW_WAVE_EVENT, Wave } from "../lib/api";
import { Bg, thumbOf } from "./RotatingBackground";
import { tidyTitle } from "./PhotoInfoCard";
import { SceneAttachment } from "./SceneAttachment";

const MAX = 280;
export const sceneThumb = (url: string) => (url.startsWith("/api/") ? mediaUrl(url) : thumbOf(url));

export function ShareSceneButton({ scene, pill }: { scene: Bg; pill: string }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const cast = async () => {
    setBusy(true);
    try {
      const w = await api<Wave>("/waves/scene", { method: "POST", json: { url: scene.url, text } });
      window.dispatchEvent(new CustomEvent<Wave>(NEW_WAVE_EVENT, { detail: w }));
      toast.success("Your view is out on the open sea");
      setOpen(false);
      setText("");
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button data-testid="share-scene-btn" aria-label="Share this view as a wave" title="share this view" className={`${pill} h-12 w-12 justify-center px-0`}>
          <Share2 size={15} className="text-[#7DD3FC]" />
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="tide-fade fixed inset-0 z-50 bg-[#020812]/70 backdrop-blur-sm" />
        <Dialog.Content data-testid="share-scene-dialog" className="tide-pop fixed left-1/2 top-[10vh] z-50 w-[94vw] max-w-lg -translate-x-1/2 rounded-2xl border border-[#1E3A57] bg-[#0B1724] p-4 text-[#F0F9FF]">
          <div className="flex items-center justify-between">
            <Dialog.Title className="font-display text-lg font-semibold">Share this view</Dialog.Title>
            <Dialog.Close data-testid="share-scene-close-btn" aria-label="Close" className="rounded-full p-1.5 hover:bg-[#102235]"><X size={18} /></Dialog.Close>
          </div>
          <Dialog.Description className="sr-only">Post the current scene as a wave with its place and map pin</Dialog.Description>
          <textarea data-testid="share-scene-text" value={text} onChange={(e) => setText(e.target.value)} rows={2} autoFocus
            placeholder={`say something about ${tidyTitle(scene.title) || "this view"}…`} className="mt-3 w-full resize-none bg-transparent text-[15px] outline-none placeholder:text-[#577390]" />
          <SceneAttachment scene={scene} />
          <div className="flex items-center justify-end gap-3">
            <span className={`font-mono text-xs ${text.length > MAX ? "text-[#FF6B6B]" : "text-[#577390]"}`}>{MAX - text.length}</span>
            <button data-testid="share-scene-cast-btn" onClick={cast} disabled={busy || text.length > MAX}
              className="tide-btn rounded-full bg-gradient-to-r from-[#FF6B6B] to-[#FF8E72] px-5 py-2 text-sm font-bold text-white disabled:opacity-50">
              {busy ? "Casting…" : "Cast Wave"}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function FavouritesStrip({ favs, current, onPick }: { favs: string[]; current: string; onPick: (url: string) => void }) {
  if (!favs.length) return null;
  return (
    <div data-testid="favourites-strip" className="flex max-w-[420px] gap-1.5 overflow-x-auto rounded-xl bg-[#070F18]/45 p-1.5 backdrop-blur-md">
      {favs.map((u, i) => (
        <button key={u} data-testid={`favourite-scene-${i}`} onClick={() => u !== current && onPick(u)} aria-label={`Show favourite scene ${i + 1}`}
          className={`h-10 w-14 shrink-0 overflow-hidden rounded-md border-2 transition-transform hover:-translate-y-0.5 ${u === current ? "border-[#7DD3FC]" : "border-transparent opacity-80 hover:opacity-100"}`}>
          <img src={sceneThumb(u)} alt="" loading="lazy" className="h-full w-full object-cover" />
        </button>
      ))}
    </div>
  );
}

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "good morning" : h < 18 ? "good afternoon" : "good evening";
};

export function SceneGreeting({ scene, name, onKeep, onDismiss }: { scene: Bg; name: string; onKeep: () => void; onDismiss: () => void }) {
  return (
    <div data-testid="scene-of-the-day" className="tide-rise absolute left-6 top-8 z-10 hidden max-w-sm items-start gap-3 rounded-2xl border border-[#7DD3FC]/25 bg-[#070F18]/60 p-3.5 pr-2 text-[#F0F9FF] backdrop-blur-md sm:flex">
      <Sun size={18} className="mt-0.5 shrink-0 text-[#FBBF24]" />
      <div className="min-w-0">
        <p className="text-sm font-semibold">{greeting()}, {name.split(" ")[0].toLowerCase()}</p>
        <p className="mt-0.5 text-xs text-[#C9DCEC]">today's view, picked for you: <span data-testid="scene-of-the-day-place" className="text-[#7DD3FC]">{tidyTitle(scene.title)}</span></p>
        <button data-testid="scene-of-the-day-keep-btn" onClick={onKeep} className="mt-2 text-xs font-semibold text-[#7DD3FC] hover:underline">make it my cover</button>
      </div>
      <button data-testid="scene-of-the-day-dismiss-btn" onClick={onDismiss} aria-label="Back to my cover" title="back to my cover" className="rounded-full p-1 text-[#8BA2B9] hover:bg-[#102235] hover:text-white"><X size={14} /></button>
    </div>
  );
}
