import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { CalendarDays, Instagram } from "lucide-react";
import { format } from "date-fns";
import { api, errMsg, mediaUrl, Profile } from "../lib/api";
import { Avatar } from "../components/Avatar";
import { FollowButton } from "../components/FollowButton";
import { WaveList } from "../components/WaveList";
import { TideLoader } from "../components/TideLoader";
import { PageHeader } from "../components/PageHeader";
import { EditProfileDialog } from "../components/EditProfileDialog";

export default function ProfilePage() {
  const { handle = "" } = useParams();
  const [p, setP] = useState<Profile | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"waves" | "echoes">("waves");
  const [editing, setEditing] = useState(false);
  const [version, setVersion] = useState(0);

  const load = useCallback(() => {
    api<Profile>(`/users/${handle}`).then(setP).catch((e) => setError(errMsg(e)));
  }, [handle]);

  useEffect(() => {
    setP(null);
    setError("");
    setTab("waves");
    load();
  }, [load]);

  if (error) return (<><PageHeader title="Profile" /><p className="p-10 text-center text-[#8BA2B9]" data-testid="profile-error">{error}</p></>);
  if (!p) return <TideLoader label="Charting profile" />;

  const tabCls = (on: boolean) => `relative flex-1 py-4 text-sm font-semibold transition-colors hover:bg-[#102235]/30 ${on ? "text-[#F0F9FF]" : "text-[#8BA2B9]"}`;
  return (
    <div data-testid="profile-page">
      <PageHeader title={p.name} sub={`${p.waves_count} waves`} />
      <div className="relative h-44 w-full bg-gradient-to-r from-[#0E273F] via-[#103E5C] to-[#0A1A2E] sm:h-52">
        {p.banner && <img src={mediaUrl(p.banner)} alt="" className="h-full w-full object-cover" data-testid="profile-banner" />}
        {p.banner_credit && (
          <a href={p.banner_credit.page} target="_blank" rel="noreferrer" data-testid="profile-banner-credit"
            className="absolute bottom-1.5 right-2 rounded bg-[#070F18]/60 px-1.5 py-0.5 font-mono text-[9px] text-[#C9DCEC] backdrop-blur-sm hover:text-white">
            {p.banner_credit.artist} · {p.banner_credit.license}
          </a>
        )}
      </div>
      <div className="px-4">
        <div className="flex items-end justify-between">
          <div className="-mt-14 rounded-full bg-[#070F18] p-1 sm:-mt-16">
            <Avatar user={p} className="w-28 h-28 sm:w-32 sm:h-32" />
          </div>
          <div className="pt-3">
            {p.is_me ? (
              <button data-testid="profile-edit-btn" onClick={() => setEditing(true)} className="tide-btn rounded-full border border-[#1E3A57] px-4 py-1.5 text-sm font-semibold hover:bg-[#102235]">Edit profile</button>
            ) : (
              <FollowButton key={p.user_id} handle={p.handle || ""} initial={p.is_following} testId="profile-follow-btn" onChange={(is_following, followers_count) => setP({ ...p, is_following, followers_count })} />
            )}
          </div>
        </div>
        <h2 className="mt-3 font-display text-2xl font-bold" data-testid="profile-name">{p.name}</h2>
        <p className="text-sm text-[#8BA2B9]" data-testid="profile-handle">@{p.handle}</p>
        {p.bio && <p className="mt-3 whitespace-pre-wrap text-[15px] leading-relaxed" data-testid="profile-bio">{p.bio}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#577390]">
          {p.created_at && <span className="flex items-center gap-1.5"><CalendarDays size={15} /> Joined the tide {format(new Date(p.created_at), "MMMM yyyy")}</span>}
          {p.instagram && (
            <a href={`https://instagram.com/${p.instagram}`} target="_blank" rel="noreferrer" data-testid="profile-instagram-badge"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#DD2A7B]/40 bg-[#DD2A7B]/10 px-2.5 py-0.5 text-xs font-semibold text-[#F472B6] transition hover:bg-[#DD2A7B]/20">
              <Instagram size={13} /> @{p.instagram}
            </a>
          )}
        </div>
        <div className="mt-3 flex gap-5 text-sm text-[#8BA2B9]">
          <span><b className="text-[#F0F9FF]" data-testid="profile-following-count">{p.following_count}</b> Following</span>
          <span><b className="text-[#F0F9FF]" data-testid="profile-followers-count">{p.followers_count}</b> Followers</span>
        </div>
      </div>
      <div className="mt-4 flex border-b border-[#1E3A57]">
        {(["waves", "echoes"] as const).map((t) => (
          <button key={t} data-testid={`profile-tab-${t}`} onClick={() => setTab(t)} className={tabCls(tab === t)}>
            {t === "waves" ? "Waves" : "Echoes"}
            {tab === t && <span className="absolute bottom-0 left-1/3 right-1/3 h-1 rounded-full bg-[#38BDF8]" />}
          </button>
        ))}
      </div>
      <WaveList
        key={`${p.user_id}-${tab}-${version}`}
        path={`/users/${p.handle}/waves?tab=${tab}`}
        empty={<p className="px-6 py-14 text-center text-sm text-[#577390]">{tab === "waves" ? "No waves cast yet." : "No echoes yet."}</p>}
      />
      {p.is_me && editing && <EditProfileDialog open={editing} setOpen={setEditing} onSaved={() => { load(); setVersion((v) => v + 1); }} />}
    </div>
  );
}
