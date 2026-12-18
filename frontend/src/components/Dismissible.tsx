import { ReactNode } from "react";
import { X } from "lucide-react";
import { hideFeature, showAllFeatures, useHidden } from "../lib/hidden";

export function Dismissible({ id, label, children, className = "" }: { id: string; label: string; children: ReactNode; className?: string }) {
  const hidden = useHidden();
  if (hidden.has(id)) return null;
  return (
    <div className={`group/dismiss relative ${className}`} data-testid={`feature-${id}`}>
      {children}
      <button data-testid={`close-${id}-btn`} onClick={() => hideFeature(id)} aria-label={`Hide ${label}`} title={`hide ${label}`}
        className="absolute -right-2 -top-2 z-20 flex h-5 w-5 items-center justify-center rounded-full border border-[#1E3A57] bg-[#070F18]/90 text-[#8BA2B9] opacity-0 transition-opacity hover:text-white focus-visible:opacity-100 group-hover/dismiss:opacity-100">
        <X size={11} />
      </button>
    </div>
  );
}

export function ShowHiddenLink({ className = "" }: { className?: string }) {
  const hidden = useHidden();
  if (!hidden.size) return null;
  return (
    <button data-testid="show-hidden-btn" onClick={showAllFeatures} className={className}>
      show hidden ({hidden.size})
    </button>
  );
}
