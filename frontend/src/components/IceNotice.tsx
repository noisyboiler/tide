import { Snowflake } from "lucide-react";

export function IceNotice({ text }: { text: string }) {
  return (
    <div data-testid="ice-notice" role="alert" className="mt-3 flex max-w-xl items-start gap-3 rounded-2xl border border-[#A5F3FC]/60 bg-[#A5F3FC]/10 px-4 py-3 text-[#CFFAFE]">
      <Snowflake size={20} className="mt-0.5 shrink-0 animate-[spin_12s_linear_infinite] text-[#A5F3FC]" />
      <p className="text-sm sm:text-base">
        <span className="font-semibold">Sea ice and freezing water.</span> {text}. cold shock can stop you breathing within a minute, and ice floes can drift in fast. stay on the shore and keep back from the ice edge
      </p>
    </div>
  );
}
