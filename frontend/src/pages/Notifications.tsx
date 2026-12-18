import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { formatDistanceToNowStrict } from "date-fns";
import { CalendarDays, Mail, MessageCircle, Shell, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg, Me, NOTIFS_READ_EVENT, User } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Avatar } from "../components/Avatar";
import { TideLoader } from "../components/TideLoader";

interface Notif {
  id: string;
  type: "follow" | "shell" | "echo";
  created_at: string;
  read: boolean;
  actor: User;
  wave_id: string | null;
  snippet: string;
}

const META = {
  follow: { icon: UserPlus, color: "#38BDF8", text: "followed you" },
  shell: { icon: Shell, color: "#FF6B6B", text: "shelled your wave" },
  echo: { icon: MessageCircle, color: "#14B8A6", text: "echoed your wave" },
};

function NotifRow({ n }: { n: Notif }) {
  const navigate = useNavigate();
  const { icon: Icon, color, text } = META[n.type];
  const go = () => navigate(n.wave_id ? `/wave/${n.wave_id}` : `/u/${n.actor.handle}`);
  return (
    <button data-testid={`notification-${n.id}`} onClick={go}
      className={`tide-rise flex w-full gap-3 border-b border-[#1E3A57]/50 px-4 py-4 text-left transition-colors hover:bg-[#102235]/40 ${n.read ? "" : "bg-[#38BDF8]/[0.05]"}`}>
      <Icon size={22} style={{ color }} fill={n.type === "shell" ? color : "none"} className="mt-1 shrink-0" />
      <div className="min-w-0 flex-1">
        <Avatar user={n.actor} className="w-9 h-9" />
        <p className="mt-2 text-[15px]">
          <span className="font-semibold">{n.actor.name}</span> <span className="text-[#8BA2B9]">{text}</span>
          <span className="ml-2 font-mono text-xs text-[#577390]">{formatDistanceToNowStrict(new Date(n.created_at))} ago</span>
        </p>
        {n.snippet && <p className="mt-1 line-clamp-2 text-sm text-[#8BA2B9]">{n.snippet}</p>}
      </div>
      {!n.read && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#38BDF8]" data-testid="notification-unread-dot" />}
    </button>
  );
}

function SettingToggle({ field, label, title, icon: Icon }: { field: "email_alerts" | "weekly_digest"; label: string; title: string; icon: typeof Mail }) {
  const { user, setUser } = useAuth();
  const [busy, setBusy] = useState(false);
  if (!user) return null;
  const on = user[field] !== false;
  const flip = async () => {
    setBusy(true);
    try {
      setUser(await api<Me>("/me", { method: "PATCH", json: { [field]: !on } }));
      toast.success(`${label} turned ${on ? "off" : "on"}`);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <button data-testid={`${field.replace("_", "-")}-toggle`} role="switch" aria-checked={on} onClick={flip} disabled={busy}
      className="flex items-center gap-2 text-xs text-[#8BA2B9] disabled:opacity-60" title={title}>
      <Icon size={15} /> {label}
      <span className={`relative inline-block h-5 w-9 shrink-0 rounded-full transition-colors ${on ? "bg-[#14B8A6]" : "bg-[#1E3A57]"}`}>
        <span className={`absolute left-0 top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${on ? "translate-x-[18px]" : "translate-x-0.5"}`} />
      </span>
    </button>
  );
}

export default function NotificationsPage() {
  const [items, setItems] = useState<Notif[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Notif[]>("/notifications")
      .then((list) => {
        setItems(list);
        if (list.some((n) => !n.read))
          api("/notifications/read", { method: "POST" }).then(() => window.dispatchEvent(new Event(NOTIFS_READ_EVENT))).catch(() => {});
      })
      .catch((e) => setError(errMsg(e)));
  }, []);

  return (
    <div data-testid="notifications-page">
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-[#1E3A57] bg-[#070F18]/85 px-4 py-4 backdrop-blur-md max-sm:top-[57px]">
        <h1 className="font-display text-xl font-semibold">Notifications</h1>
        <div className="flex flex-col items-end gap-2 sm:flex-row sm:items-center sm:gap-5">
          <SettingToggle field="email_alerts" label="Email alerts" title="Email me when someone follows me or echoes my wave" icon={Mail} />
          <SettingToggle field="weekly_digest" label="Weekly digest" title="Email me a Sunday summary of my week on Tide" icon={CalendarDays} />
        </div>
      </div>
      {error && <p className="p-8 text-center text-sm text-[#FF6B6B]">{error}</p>}
      {!items && !error && <TideLoader label="Checking the tide line" />}
      {items?.length === 0 && (
        <div className="px-8 py-16" data-testid="notifications-empty">
          <h2 className="font-display text-2xl font-semibold">Quiet shores</h2>
          <p className="mt-2 text-sm text-[#8BA2B9]">When sailors follow you, shell your waves or echo back, you'll see it here.</p>
        </div>
      )}
      {items?.map((n) => <NotifRow key={n.id} n={n} />)}
    </div>
  );
}
