import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Waves, X } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg, Me, mediaUrl } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Avatar } from "./Avatar";
import { ImagePicker } from "./ImagePicker";
import { CoastalCoverPicker } from "./CoastalCoverPicker";

export function EditProfileDialog({ open, setOpen, onSaved }: { open: boolean; setOpen: (v: boolean) => void; onSaved: () => void }) {
  const { user, setUser } = useAuth();
  const [name, setName] = useState(user?.name || "");
  const [bio, setBio] = useState(user?.bio || "");
  const [avatar, setAvatar] = useState<{ path?: string; url: string }>({ url: user?.avatar || "" });
  const [banner, setBanner] = useState<{ path?: string; url: string; coastal?: string }>({ url: user?.banner || "" });
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      const me = await api<Me>("/me", { method: "PATCH", json: { name, bio, avatar_path: avatar.path, banner_path: banner.path, coastal_banner: banner.coastal } });
      setUser(me);
      toast.success("Profile updated");
      setOpen(false);
      onSaved();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const field = "mt-2 w-full rounded-xl border border-[#1E3A57] bg-[#102235] px-3 py-3 outline-none focus:border-[#38BDF8]";
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[#020812]/75 backdrop-blur-sm tide-fade" />
        <Dialog.Content data-testid="edit-profile-dialog" className="fixed left-1/2 top-[6vh] z-50 max-h-[88vh] w-[94vw] max-w-xl -translate-x-1/2 overflow-y-auto rounded-2xl border border-[#1E3A57] bg-[#0B1724] tide-pop">
          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-3">
              <Dialog.Close data-testid="edit-profile-close-btn" aria-label="Close" className="rounded-full p-1.5 hover:bg-[#102235]"><X size={18} /></Dialog.Close>
              <Dialog.Title className="font-display text-lg font-semibold">Edit profile</Dialog.Title>
            </div>
            <button data-testid="edit-profile-save-btn" disabled={busy || !name.trim()} onClick={save} className="tide-btn rounded-full bg-[#F0F9FF] px-5 py-1.5 text-sm font-semibold text-[#070F18] disabled:opacity-50">
              {busy ? "Saving…" : "Save"}
            </button>
          </div>
          <Dialog.Description className="sr-only">Update your name, bio and photos</Dialog.Description>
          <div className="relative h-36 bg-gradient-to-r from-[#0E273F] via-[#103E5C] to-[#0A1A2E]">
            {banner.url && <img src={mediaUrl(banner.url)} alt="" className="h-full w-full object-cover" />}
            <ImagePicker testId="edit-banner-btn" label="Change cover image" className="absolute left-1/2 top-1/2 h-10 w-10 -translate-x-1/2 -translate-y-1/2" onUploaded={(path, url) => setBanner({ path, url })} />
            <button type="button" data-testid="choose-coastal-cover-btn" onClick={() => setPicking((v) => !v)}
              className="absolute bottom-2 right-2 flex items-center gap-1.5 rounded-full bg-[#070F18]/70 px-3 py-1.5 text-xs font-semibold text-[#F0F9FF] backdrop-blur-md hover:bg-[#070F18]/90">
              <Waves size={14} className="text-[#38BDF8]" /> {picking ? "Close coastal photos" : "Pick a coastal photo"}
            </button>
          </div>
          {picking && (
            <div className="border-b border-[#1E3A57]/60 p-4">
              <CoastalCoverPicker selected={banner.coastal} onPick={(url) => setBanner({ url, coastal: url })} />
            </div>
          )}
          <div className={`relative ml-4 inline-block rounded-full bg-[#0B1724] p-1 ${picking ? "mt-3" : "-mt-10"}`}>
            <Avatar user={{ name, avatar: avatar.url }} className="w-20 h-20" />
            <ImagePicker testId="edit-avatar-btn" label="Change profile photo" className="absolute left-1/2 top-1/2 h-9 w-9 -translate-x-1/2 -translate-y-1/2" onUploaded={(path, url) => setAvatar({ path, url })} />
          </div>
          <div className="space-y-4 p-4 pb-6">
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#8BA2B9]">
              Name
              <input data-testid="edit-profile-name-input" value={name} maxLength={50} onChange={(e) => setName(e.target.value)} className={`${field} text-base normal-case tracking-normal text-[#F0F9FF]`} />
            </label>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#8BA2B9]">
              Bio
              <textarea data-testid="edit-profile-bio-input" value={bio} maxLength={160} rows={3} onChange={(e) => setBio(e.target.value)} className={`${field} resize-none text-base normal-case tracking-normal text-[#F0F9FF]`} />
            </label>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
