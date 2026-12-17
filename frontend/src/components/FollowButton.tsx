import { useState } from "react";
import { toast } from "sonner";
import { api, errMsg } from "../lib/api";

interface Props {
  handle: string;
  initial: boolean;
  onChange?: (following: boolean, followers: number) => void;
  testId?: string;
}

export function FollowButton({ handle, initial, onChange, testId = `follow-btn-${handle}` }: Props) {
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [hover, setHover] = useState(false);

  const click = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setBusy(true);
    try {
      const r = await api<{ is_following: boolean; followers_count: number }>(`/users/${handle}/follow`, { method: on ? "DELETE" : "POST" });
      setOn(r.is_following);
      onChange?.(r.is_following, r.followers_count);
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      data-testid={testId}
      disabled={busy}
      onClick={click}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      className={`tide-btn shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold disabled:opacity-60 ${
        on ? "border border-[#1E3A57] text-[#F0F9FF] hover:border-red-400/60 hover:text-red-400" : "bg-[#F0F9FF] text-[#070F18] hover:bg-white"
      }`}
    >
      {on ? (hover ? "Unfollow" : "Following") : "Follow"}
    </button>
  );
}
