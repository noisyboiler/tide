import { useState } from "react";
import { mediaUrl, User } from "../lib/api";

export function Avatar({ user, className = "w-11 h-11" }: { user: Pick<User, "name" | "avatar">; className?: string }) {
  const [broken, setBroken] = useState(false);
  const src = mediaUrl(user.avatar);
  const initials = (user.name || "?").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  if (!src || broken) {
    return (
      <span
        className={`${className} shrink-0 rounded-full bg-gradient-to-br from-[#0EA5E9] to-[#14B8A6] text-[#070F18] font-display font-bold flex items-center justify-center text-sm`}
      >
        {initials}
      </span>
    );
  }
  return (
    <img
      src={src}
      alt={user.name}
      onError={() => setBroken(true)}
      className={`${className} shrink-0 rounded-full object-cover border border-[#1E3A57]`}
    />
  );
}
