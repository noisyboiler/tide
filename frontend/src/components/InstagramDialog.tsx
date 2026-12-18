import { useCallback, useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Check, ExternalLink, Instagram, Play, Layers, Share2, X } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg, NEW_WAVE_EVENT, Wave } from "../lib/api";
import { TideLoader } from "./TideLoader";

interface Status {
  configured: boolean;
  connected: boolean;
  username: string | null;
}
interface Media {
  id: string;
  caption?: string;
  media_type: string;
  media_url?: string;
  thumbnail_url?: string;
  permalink: string;
  timestamp: string;
}
interface MediaPage {
  username: string | null;
  items: Media[];
  next_cursor: string | null;
}

function MediaTile({ m }: { m: Media }) {
  const src = m.media_type === "VIDEO" ? m.thumbnail_url : m.media_url || m.thumbnail_url;
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const share = async () => {
    setState("busy");
    try {
      const w = await api<Wave>("/instagram/share", { method: "POST", json: { media_id: m.id } });
      window.dispatchEvent(new CustomEvent<Wave>(NEW_WAVE_EVENT, { detail: w }));
      toast.success("Shared to Tide as a new wave");
      setState("done");
    } catch (e) {
      toast.error(errMsg(e));
      setState("idle");
    }
  };
  return (
    <div className="flex flex-col gap-1.5">
    <a href={m.permalink} target="_blank" rel="noreferrer" data-testid={`ig-media-${m.id}`} title={m.caption || "Open on Instagram"}
      className="group relative block aspect-square overflow-hidden rounded-lg border border-[#1E3A57]/60 bg-[#102235]">
      {src ? <img src={src} alt={m.caption || "Instagram post"} loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
        : <span className="flex h-full items-center justify-center p-2 text-center text-xs text-[#8BA2B9]">Open on Instagram</span>}
      {m.media_type === "VIDEO" && <Play size={16} className="absolute right-2 top-2 drop-shadow" fill="white" />}
      {m.media_type === "CAROUSEL_ALBUM" && <Layers size={16} className="absolute right-2 top-2 drop-shadow" />}
      <span className="absolute inset-x-0 bottom-0 line-clamp-2 bg-gradient-to-t from-[#070F18]/90 to-transparent p-2 text-[11px] opacity-0 transition-opacity group-hover:opacity-100">
        {m.caption}
      </span>
    </a>
    {src && (
      <button data-testid={`ig-share-btn-${m.id}`} onClick={share} disabled={state !== "idle"}
        className="tide-btn flex items-center justify-center gap-1.5 rounded-full border border-[#1E3A57] py-1.5 text-xs font-semibold text-[#38BDF8] hover:border-[#38BDF8] hover:bg-[#38BDF8]/10 disabled:opacity-60">
        {state === "done" ? <><Check size={13} /> Shared</> : <><Share2 size={13} /> {state === "busy" ? "Sharing…" : "Share to Tide"}</>}
      </button>
    )}
    </div>
  );
}

export function InstagramDialog({ open, setOpen }: { open: boolean; setOpen: (v: boolean) => void }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [page, setPage] = useState<MediaPage | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const loadMedia = useCallback(async (after?: string) => {
    setError("");
    try {
      const p = await api<MediaPage>(`/instagram/media${after ? `?after=${encodeURIComponent(after)}` : ""}`);
      setPage((cur) => (after && cur ? { ...p, items: [...cur.items, ...p.items] } : p));
    } catch (e) {
      setError(errMsg(e));
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setPage(null);
    api<Status>("/instagram/status")
      .then((s) => {
        setStatus(s);
        if (s.connected && s.configured) loadMedia();
      })
      .catch((e) => setError(errMsg(e)));
  }, [open, loadMedia]);

  const connect = async () => {
    setBusy(true);
    try {
      const { url } = await api<{ url: string }>("/instagram/connect", { method: "POST", json: { origin: window.location.origin } });
      window.location.href = url;
    } catch (e) {
      toast.error(errMsg(e));
      setBusy(false);
    }
  };

  const disconnect = async () => {
    try {
      await api("/instagram/connection", { method: "DELETE" });
      setStatus((s) => (s ? { ...s, connected: false, username: null } : s));
      setPage(null);
      toast.success("Instagram disconnected");
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const connectBtn = (label: string) => (
    <button data-testid="ig-connect-btn" onClick={connect} disabled={busy}
      className="tide-btn inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#F58529] via-[#DD2A7B] to-[#8134AF] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
      <Instagram size={17} /> {busy ? "Opening Instagram…" : label}
    </button>
  );

  let body;
  if (!status && !error) body = <TideLoader label="Checking Instagram" />;
  else if (status && !status.configured)
    body = (
      <div data-testid="ig-not-configured" className="px-6 py-12 text-center">
        <p className="font-display text-lg font-semibold">Instagram isn't set up yet</p>
        <p className="mt-2 text-sm text-[#8BA2B9]">The site owner still needs to add the Instagram app keys. Check back soon.</p>
      </div>
    );
  else if (status && !status.connected)
    body = (
      <div data-testid="ig-connect-panel" className="px-6 py-10 text-center">
        <p className="font-display text-lg font-semibold">Bring your Instagram posts aboard</p>
        <p className="mx-auto mt-2 max-w-sm text-sm text-[#8BA2B9]">Connect your Instagram account to see the photos and videos you've posted. Works with Business and Creator accounts.</p>
        <div className="mt-6">{connectBtn("Connect Instagram")}</div>
      </div>
    );
  else
    body = (
      <div className="p-4">
        {error && (
          <div className="mb-4 rounded-xl border border-[#FF6B6B]/40 bg-[#FF6B6B]/10 p-3 text-sm" data-testid="ig-error">
            <p>{error}</p>
            {/reconnect/i.test(error) && <div className="mt-3">{connectBtn("Reconnect Instagram")}</div>}
          </div>
        )}
        {!page && !error && <TideLoader label="Pulling in your posts" />}
        {page && page.items.length === 0 && <p className="py-10 text-center text-sm text-[#577390]">No posts on this Instagram account yet.</p>}
        {page && (
          <div className="grid grid-cols-3 gap-2" data-testid="ig-media-grid">
            {page.items.map((m) => <MediaTile key={m.id} m={m} />)}
          </div>
        )}
        {page?.next_cursor && (
          <button data-testid="ig-load-more-btn" onClick={() => loadMedia(page.next_cursor || undefined)} className="mt-4 w-full rounded-full py-2.5 text-sm font-semibold text-[#38BDF8] hover:bg-[#102235]">
            Load more posts
          </button>
        )}
      </div>
    );

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[#020812]/75 backdrop-blur-sm tide-fade" />
        <Dialog.Content data-testid="instagram-dialog" className="fixed left-1/2 top-[6vh] z-50 flex max-h-[88vh] w-[94vw] max-w-2xl -translate-x-1/2 flex-col overflow-hidden rounded-2xl border border-[#1E3A57] bg-[#0B1724] tide-pop">
          <div className="flex items-center justify-between border-b border-[#1E3A57]/60 px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <Instagram size={20} className="text-[#DD2A7B]" />
              <div className="min-w-0">
                <Dialog.Title className="font-display text-lg font-semibold">My Instagram</Dialog.Title>
                {status?.username && <p className="truncate text-xs text-[#8BA2B9]" data-testid="ig-username">@{status.username}</p>}
              </div>
            </div>
            <div className="flex items-center gap-1">
              {status?.username && (
                <a href={`https://instagram.com/${status.username}`} target="_blank" rel="noreferrer" aria-label="Open on Instagram" className="rounded-full p-2 text-[#8BA2B9] hover:bg-[#102235]"><ExternalLink size={17} /></a>
              )}
              {status?.connected && (
                <button data-testid="ig-disconnect-btn" onClick={disconnect} className="rounded-full px-3 py-1.5 text-xs font-semibold text-[#8BA2B9] hover:bg-[#102235] hover:text-[#FF6B6B]">Disconnect</button>
              )}
              <Dialog.Close data-testid="ig-dialog-close-btn" aria-label="Close" className="rounded-full p-1.5 hover:bg-[#102235]"><X size={18} /></Dialog.Close>
            </div>
          </div>
          <Dialog.Description className="sr-only">Your own Instagram posts</Dialog.Description>
          <div className="overflow-y-auto">{body}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
