import { useNavigate } from "react-router-dom";
import { User } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Avatar } from "./Avatar";
import { FollowButton } from "./FollowButton";

export function UserRow({ person, following = !!person.is_following, showBio }: { person: User; following?: boolean; showBio?: boolean }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  return (
    <div
      data-testid={`user-row-${person.handle}`}
      onClick={() => navigate(`/u/${person.handle}`)}
      className="flex cursor-pointer items-start gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-[#102235]/60"
    >
      <Avatar user={person} className="w-10 h-10" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-[#F0F9FF]">{person.name}</p>
        <p className="truncate text-xs text-[#8BA2B9]">@{person.handle}</p>
        {showBio && person.bio && <p className="mt-1 line-clamp-2 text-sm text-[#C9DCEC]">{person.bio}</p>}
      </div>
      {person.handle && user?.user_id !== person.user_id && <FollowButton handle={person.handle} initial={following} />}
    </div>
  );
}
