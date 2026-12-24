import { useEffect } from "react";
import { toast } from "sonner";
import { api } from "../lib/api";

const shown: Record<string, number> = {};

export function FeedLimits() {
  useEffect(() => {
    const check = () => {
      if (document.hidden) return;
      api<{ items: { feed: string; minutes: number }[] }>("/limits").then((r) => {
        for (const l of r.items || []) {
          if ((shown[l.feed] || 0) > Date.now()) continue;
          shown[l.feed] = Date.now() + l.minutes * 60000;
          toast(`${l.feed} are taking a break`, { id: `limit-${l.feed}`, duration: 9000,
            description: `we've reached the free data limit for ${l.feed}. some details may be missing, back in about ${l.minutes} min${l.minutes === 1 ? "" : "s"}` });
        }
      }).catch(() => {});
    };
    check();
    const t = setInterval(check, 45000);
    return () => clearInterval(t);
  }, []);
  return null;
}
