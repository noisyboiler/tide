import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { formatDistanceToNowStrict } from "date-fns";
import { Gem, Lock, Pin, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg } from "../lib/api";
import { TideLoader } from "./TideLoader";

interface Note {
  note_id: string;
  text: string;
  created_at: string;
  pinned?: boolean;
}

const order = (list: Note[]) => [...list].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.created_at.localeCompare(a.created_at));

export function MySpace() {
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Note[]>("/notes").then(setNotes).catch(() => setNotes([]));
  }, []);

  const add = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try {
      const n = await api<Note>("/notes", { method: "POST", json: { text } });
      setNotes((cur) => order([n, ...(cur || [])]));
      setText("");
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const togglePin = async (n: Note) => {
    try {
      await api(`/notes/${n.note_id}/pin`, { method: "POST", json: { pinned: !n.pinned } });
      setNotes((cur) => order((cur || []).map((x) => (x.note_id === n.note_id ? { ...x, pinned: !n.pinned } : x))));
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const remove = async (id: string) => {
    try {
      await api(`/notes/${id}`, { method: "DELETE" });
      setNotes((cur) => (cur || []).filter((n) => n.note_id !== id));
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  return (
    <div data-testid="my-space" className="p-4">
      <div className="mb-4 flex items-center justify-between">
        <p className="flex items-center gap-2 text-sm text-[#8BA2B9]"><Lock size={14} /> Only you can see this space</p>
        <Link to="/treasure" data-testid="my-space-treasure-link" className="flex items-center gap-1.5 text-xs font-semibold text-[#F59E0B] hover:underline"><Gem size={13} /> Treasure Chest</Link>
      </div>
      <div className="rounded-2xl border border-[#1E3A57] bg-[#0B1724] p-3">
        <textarea data-testid="my-space-note-input" value={text} maxLength={1000} rows={3} onChange={(e) => setText(e.target.value)}
          placeholder="A private log entry: a tide time, a spot to surf, a thought…" className="w-full resize-none bg-transparent text-[15px] outline-none placeholder:text-[#577390]" />
        <div className="flex justify-end">
          <button data-testid="my-space-add-btn" disabled={busy || !text.trim()} onClick={add} className="tide-btn rounded-full bg-[#14B8A6] px-4 py-1.5 text-sm font-semibold text-[#070F18] disabled:opacity-40">
            {busy ? "Saving…" : "Save to log"}
          </button>
        </div>
      </div>
      {!notes && <TideLoader label="Opening your log" />}
      {notes?.length === 0 && <p className="py-10 text-center text-sm text-[#577390]" data-testid="my-space-empty">Your captain's log is empty</p>}
      <div className="mt-4 space-y-2">
        {notes?.map((n) => (
          <div key={n.note_id} data-testid={`note-${n.note_id}`} className={`tide-rise group flex gap-3 rounded-xl border px-4 py-3 ${n.pinned ? "border-[#F59E0B]/50 bg-[#F59E0B]/5" : "border-[#1E3A57]/60"}`}>
            <div className="min-w-0 flex-1">
              {n.pinned && <p data-testid={`note-pinned-label-${n.note_id}`} className="mb-1 flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[#F59E0B]"><Pin size={10} /> pinned</p>}
              <p className="whitespace-pre-wrap break-words text-[15px]">{n.text}</p>
              <p className="mt-1 font-mono text-[10px] text-[#577390]">{formatDistanceToNowStrict(new Date(n.created_at))} ago</p>
            </div>
            <button data-testid={`note-pin-${n.note_id}`} onClick={() => togglePin(n)} aria-label={n.pinned ? "Unpin note" : "Pin note"}
              className={`self-start rounded-full p-1.5 transition-colors ${n.pinned ? "text-[#F59E0B]" : "text-[#577390] hover:text-[#F59E0B]"}`}><Pin size={15} fill={n.pinned ? "currentColor" : "none"} /></button>
            <button data-testid={`note-delete-${n.note_id}`} onClick={() => remove(n.note_id)} aria-label="Delete note" className="self-start rounded-full p-1.5 text-[#577390] hover:text-red-400"><Trash2 size={15} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}
