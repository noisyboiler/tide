import { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

export function PageHeader({ title, sub }: { title: ReactNode; sub?: ReactNode }) {
  const navigate = useNavigate();
  return (
    <div className="sticky top-0 z-30 flex items-center gap-5 border-b border-[#1E3A57]/60 bg-[#070F18]/85 px-4 py-2.5 backdrop-blur-md max-sm:top-[57px]">
      <button data-testid="back-btn" aria-label="Back" onClick={() => navigate(-1)} className="rounded-full p-2 transition hover:bg-[#102235]">
        <ArrowLeft size={20} />
      </button>
      <div className="min-w-0">
        <h1 className="truncate font-display text-xl font-semibold">{title}</h1>
        {sub && <p className="text-xs text-[#8BA2B9]">{sub}</p>}
      </div>
    </div>
  );
}
