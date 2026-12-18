import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { formatDistanceToNowStrict } from "date-fns";
import { Gem, ImagePlus, MessageCircle, Repeat2, Shell, Trash2 } from "lucide-react";
import { ShareMenu } from "./ShareMenu";
import { toast } from "sonner";
import { api, errMsg, mediaUrl, User, Wave } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Avatar } from "./Avatar";
import { WaveText } from "./WaveText";
import { ConfirmDialog } from "./ConfirmDialog";
import { TideCardAttachment } from "./TideCardAttachment";
import { SceneAttachment } from "./SceneAttachment";

interface Props {
  wave: Wave;
  rippledBy?: User | null;
  onDeleted?: (id: string) => void;
  onUnsaved?: (id: string) => void;
  large?: boolean;
}

const ago = (iso: string) => formatDistanceToNowStrict(new Date(iso)).replace(/ (\w)\w*$/, "$1");

export function WaveCard({ wave, rippledBy, onDeleted, onUnsaved, large }: Props) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [shell, setShell] = useState({ on: wave.shelled, n: wave.shell_count });
  const [ripple, setRipple] = useState({ on: wave.rippled, n: wave.ripple_count });
  useEffect(() => setShell((s) => ({ ...s, n: wave.shell_count })), [wave.shell_count]);
  useEffect(() => setRipple((r) => ({ ...r, n: wave.ripple_count })), [wave.ripple_count]);
  const [saved, setSaved] = useState(wave.saved);
  const [confirm, setConfirm] = useState(false);
  const mine = user?.user_id === wave.author.user_id;

  const toggleSave = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const was = saved;
    setSaved(!was);
    try {
      await api(`/waves/${wave.wave_id}/bookmark`, { method: was ? "DELETE" : "POST" });
      toast.success(was ? "Removed from your Treasure Chest" : "Saved to your Treasure Chest");
      if (was) onUnsaved?.(wave.wave_id);
    } catch (err) {
      setSaved(was);
      toast.error(errMsg(err));
    }
  };

  const toggle = async (kind: "shell" | "ripple", e: React.MouseEvent) => {
    e.stopPropagation();
    const state = kind === "shell" ? shell : ripple;
    const set = kind === "shell" ? setShell : setRipple;
    set({ on: !state.on, n: state.n + (state.on ? -1 : 1) });
    try {
      const r = await api<{ active: boolean; count: number }>(`/waves/${wave.wave_id}/${kind}`, { method: state.on ? "DELETE" : "POST" });
      set({ on: r.active, n: r.count });
      if (kind === "ripple" && r.active) toast.success("Rippled to your followers");
    } catch (err) {
      set(state);
      toast.error(errMsg(err));
    }
  };

  const sink = async () => {
    setConfirm(false);
    try {
      await api(`/waves/${wave.wave_id}`, { method: "DELETE" });
      toast.success("Wave sunk");
      onDeleted?.(wave.wave_id);
    } catch (err) {
      toast.error(errMsg(err));
    }
  };

  const open = () => !large && navigate(`/wave/${wave.wave_id}`);
  const stop = (e: React.MouseEvent) => e.stopPropagation();
  const profile = `/u/${wave.author.handle}`;

  return (
    <article
      data-testid={`wave-card-${wave.wave_id}`}
      onClick={open}
      className={`tide-rise group relative border-b border-[#1E3A57]/50 px-4 py-4 transition-colors duration-150 ${large ? "" : "cursor-pointer hover:bg-[#102235]/40"}`}
    >
      {rippledBy && (
        <Link to={`/u/${rippledBy.handle}`} onClick={stop} data-testid="rippled-by-label" className="mb-2 ml-8 flex items-center gap-2 text-xs font-semibold text-[#14B8A6] hover:underline">
          <Repeat2 size={14} /> {rippledBy.name} rippled
        </Link>
      )}
      <div className="flex gap-3">
        <Link to={profile} onClick={stop} data-testid="wave-author-avatar">
          <Avatar user={wave.author} className={large ? "w-12 h-12" : "w-11 h-11"} />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className={`flex min-w-0 gap-x-1.5 ${large ? "flex-col" : "flex-wrap items-baseline"}`}>
              <Link to={profile} onClick={stop} data-testid="wave-author-name" className="truncate text-[15px] font-semibold text-[#F0F9FF] hover:underline">
                {wave.author.name}
              </Link>
              <span className="truncate text-sm text-[#8BA2B9]">@{wave.author.handle}</span>
              {!large && <span className="font-mono text-xs text-[#577390]">· {ago(wave.created_at)}</span>}
            </div>
            {mine && (
              <button
                data-testid="sink-wave-btn"
                aria-label="Sink wave"
                onClick={(e) => {
                  e.stopPropagation();
                  setConfirm(true);
                }}
                className="rounded-full p-1.5 text-[#577390] opacity-70 transition hover:bg-red-500/10 hover:text-red-400 group-hover:opacity-100"
              >
                <Trash2 size={16} />
              </button>
            )}
          </div>
          {wave.reply_to_handle && (
            <p className="text-xs text-[#577390]">
              Echoing{" "}
              <Link to={`/u/${wave.reply_to_handle}`} onClick={stop} className="text-[#38BDF8] hover:underline">
                @{wave.reply_to_handle}
              </Link>
            </p>
          )}
          {wave.text && <WaveText text={wave.text} className={`mt-1 leading-relaxed text-[#E0F2FE] ${large ? "text-xl" : "text-[15px]"}`} />}
          {wave.tide_card ? <TideCardAttachment card={wave.tide_card} /> : wave.scene ? <SceneAttachment scene={wave.scene} /> : wave.image && (
            <img data-testid="wave-image" src={mediaUrl(wave.image)} alt="" loading="lazy" className="my-2.5 max-h-[420px] w-full rounded-2xl border border-[#1E3A57]/70 object-cover" />
          )}
          {large && <p className="mt-3 font-mono text-xs text-[#577390]">{new Date(wave.created_at).toLocaleString()}</p>}
          <div className="mt-2 flex max-w-[420px] items-center justify-between text-[#8BA2B9]">
            <button data-testid="echo-action-btn" onClick={(e) => { stop(e); navigate(`/wave/${wave.wave_id}`, { state: { reply: true } }); }} className="group/a flex items-center gap-1.5 text-xs transition hover:text-[#38BDF8]">
              <span className="rounded-full p-2 transition group-hover/a:bg-[#38BDF8]/10"><MessageCircle size={17} /></span>
              <span data-testid="echo-count">{wave.echo_count}</span>
            </button>
            <button data-testid="ripple-action-btn" onClick={(e) => toggle("ripple", e)} className={`group/a flex items-center gap-1.5 text-xs transition hover:text-[#14B8A6] ${ripple.on ? "text-[#14B8A6]" : ""}`}>
              <motion.span animate={{ rotate: ripple.on ? 180 : 0 }} transition={{ duration: 0.4 }} className="rounded-full p-2 group-hover/a:bg-[#14B8A6]/10"><Repeat2 size={18} /></motion.span>
              <span data-testid="ripple-count">{ripple.n}</span>
            </button>
            <ShareMenu wave={wave} />
            <button data-testid="shell-action-btn" onClick={(e) => toggle("shell", e)} className={`group/a flex items-center gap-1.5 text-xs transition hover:text-[#FF6B6B] ${shell.on ? "text-[#FF6B6B]" : ""}`}>
              <motion.span key={String(shell.on)} animate={shell.on ? { scale: [1, 1.4, 1] } : {}} transition={{ duration: 0.35 }} className="rounded-full p-2 group-hover/a:bg-[#FF6B6B]/10">
                <Shell size={17} fill={shell.on ? "#FF6B6B" : "none"} />
              </motion.span>
              <span data-testid="shell-count">{shell.n}</span>
            </button>
            <button data-testid="photo-reply-btn" aria-label="Reply with a photo" title="Reply with a photo"
              onClick={(e) => { stop(e); navigate(`/wave/${wave.wave_id}`, { state: { reply: true, photo: true } }); }}
              className="group/a flex items-center text-xs transition hover:text-[#14B8A6]">
              <span className="rounded-full p-2 group-hover/a:bg-[#14B8A6]/10"><ImagePlus size={17} /></span>
            </button>
            <button data-testid="save-action-btn" aria-label={saved ? "Remove from Treasure Chest" : "Save to Treasure Chest"} aria-pressed={saved} onClick={toggleSave}
              className={`group/a flex items-center text-xs transition hover:text-[#F59E0B] ${saved ? "text-[#F59E0B]" : ""}`}>
              <motion.span key={String(saved)} animate={saved ? { scale: [1, 1.35, 1], rotate: [0, -12, 0] } : {}} transition={{ duration: 0.35 }} className="rounded-full p-2 group-hover/a:bg-[#F59E0B]/10">
                <Gem size={17} fill={saved ? "#F59E0B" : "none"} />
              </motion.span>
            </button>
          </div>
        </div>
      </div>
      <ConfirmDialog open={confirm} onOpenChange={setConfirm} title="Sink this wave?" body="It will be removed from your profile, the feeds and search. This can't be undone." confirmLabel="Sink wave" onConfirm={sink} />
    </article>
  );
}
