import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, errMsg, Me } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Logo } from "../components/Logo";
import { Avatar } from "../components/Avatar";
import { ImagePicker } from "../components/ImagePicker";
import { track } from "../lib/track";

export default function Onboarding() {
  const { user, setUser, logout } = useAuth();
  const [handle, setHandle] = useState("");
  const [name, setName] = useState(user?.name || "");
  const [bio, setBio] = useState("");
  const [avatarPath, setAvatarPath] = useState<string>();
  const [avatarPreview, setAvatarPreview] = useState(user?.avatar || "");
  const [check, setCheck] = useState<{ available: boolean; reason: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setCheck(null);
    if (!handle) return;
    const t = setTimeout(() => {
      api<{ available: boolean; reason: string }>(`/handles/check?handle=${encodeURIComponent(handle)}`).then(setCheck).catch(() => setCheck(null));
    }, 350);
    return () => clearTimeout(t);
  }, [handle]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const me = await api<Me>("/me/onboard", { method: "POST", json: { handle, name, bio, avatar_path: avatarPath } });
      track("sign_up", { method: "google" });
      toast.success(`Welcome aboard, @${me.handle}`);
      setUser(me);
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  const ok = check?.available && name.trim().length > 0 && !busy;
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#070F18] px-4 py-10 text-[#F0F9FF]" data-testid="onboarding-page">
      <form onSubmit={submit} className="tide-rise w-full max-w-md rounded-3xl border border-[#1E3A57] bg-[#0B1724] p-7 sm:p-9">
        <Logo />
        <h1 className="mt-8 font-display text-3xl font-bold tracking-tight">Set your sails</h1>
        <p className="mt-2 text-sm text-[#8BA2B9]">Pick the handle other sailors will know you by.</p>

        <div className="mt-7 flex items-center gap-4">
          <div className="relative">
            <Avatar user={{ name, avatar: avatarPreview }} className="w-20 h-20" />
            <ImagePicker testId="onboarding-avatar-btn" className="absolute -bottom-1 -right-1 h-8 w-8" label="Add profile photo" onUploaded={(p, url) => { setAvatarPath(p); setAvatarPreview(url); }} />
          </div>
          <p className="text-xs text-[#577390]">Optional: add a profile photo.<br />Your Google photo is used otherwise.</p>
        </div>

        <label className="mt-6 block text-xs font-semibold uppercase tracking-wider text-[#8BA2B9]">Handle</label>
        <div className="mt-2 flex items-center rounded-xl border border-[#1E3A57] bg-[#102235] px-3 focus-within:border-[#38BDF8]">
          <span className="text-[#577390]">@</span>
          <input data-testid="onboarding-handle-input" value={handle} onChange={(e) => setHandle(e.target.value.replace(/\s/g, ""))} maxLength={15} placeholder="saltyskipper" className="w-full bg-transparent px-1 py-3 outline-none placeholder:text-[#577390]" />
        </div>
        <p data-testid="onboarding-handle-status" className={`mt-1.5 h-4 text-xs ${check?.available ? "text-[#14B8A6]" : "text-[#FF6B6B]"}`}>
          {check ? (check.available ? "This handle is free" : check.reason) : ""}
        </p>

        <label className="mt-4 block text-xs font-semibold uppercase tracking-wider text-[#8BA2B9]">Display name</label>
        <input data-testid="onboarding-name-input" value={name} maxLength={50} onChange={(e) => setName(e.target.value)} className="mt-2 w-full rounded-xl border border-[#1E3A57] bg-[#102235] px-3 py-3 outline-none focus:border-[#38BDF8]" />

        <label className="mt-5 block text-xs font-semibold uppercase tracking-wider text-[#8BA2B9]">Bio</label>
        <textarea data-testid="onboarding-bio-input" value={bio} maxLength={160} onChange={(e) => setBio(e.target.value)} rows={3} placeholder="Weekend sailor. Tide-pool enthusiast." className="mt-2 w-full resize-none rounded-xl border border-[#1E3A57] bg-[#102235] px-3 py-3 outline-none placeholder:text-[#577390] focus:border-[#38BDF8]" />

        <button data-testid="onboarding-submit-btn" disabled={!ok} className="tide-btn mt-6 w-full rounded-full bg-[#FF6B6B] py-3 font-semibold text-white hover:bg-[#FA5252] disabled:opacity-40">
          {busy ? "Setting sail…" : "Set sail"}
        </button>
        <button type="button" data-testid="onboarding-logout-btn" onClick={logout} className="mt-3 w-full text-center text-xs text-[#577390] hover:text-[#8BA2B9]">
          Not you? Sign out
        </button>
      </form>
    </div>
  );
}
