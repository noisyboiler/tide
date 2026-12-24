import { History } from "lucide-react";

export function SavedLabel({ at, testId }: { at?: string | null; testId: string }) {
  if (!at) return null;
  const d = new Date(at);
  const today = d.toDateString() === new Date().toDateString();
  const time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return (
    <span data-testid={testId} title="the live feed has reached its free limit, so this is the last saved reading"
      className="ml-2 inline-flex items-center gap-1 rounded-full border border-[#FBBF24]/40 bg-[#FBBF24]/10 px-2 py-0.5 align-middle font-mono text-[10px] font-normal normal-case tracking-normal text-[#FCD34D]">
      <History size={10} /> {today ? `from earlier today, ${time}` : `saved ${d.toLocaleDateString([], { day: "numeric", month: "short" })}, ${time}`}
    </span>
  );
}
