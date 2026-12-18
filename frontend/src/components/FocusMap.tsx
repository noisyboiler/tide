import { ReactNode } from "react";
import { X } from "lucide-react";
import { setFocusPlace, useFocusPlace } from "../lib/focusPlace";
import { PhotoMap } from "./PhotoMap";
import { TideCurve } from "./TideCurve";
import { BestSwimTime } from "./BestSwimTime";
import { BeachWaves } from "./BeachWaves";
import { ShareTideCardButton } from "./ShareTideCardButton";
import { useAuth } from "../lib/auth";

export function FocusMap({ children, className = "", tideClassName = "w-40", row = false }: { children: ReactNode; className?: string; tideClassName?: string; row?: boolean }) {
  const focus = useFocusPlace();
  const { user } = useAuth();
  if (!focus) return <>{children}</>;
  return (
    <div data-testid="focus-map" className={`${row ? "flex items-end gap-2" : ""} ${className}`}>
      <div className="relative w-36">
        <PhotoMap lat={focus.lat} lon={focus.lon} testId="focus-photo-map" />
        <button data-testid="focus-map-clear-btn" onClick={() => setFocusPlace(null)} aria-label="Back to the photo's location" title="back to the photo"
          className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-[#1E3A57] bg-[#070F18]/90 text-[#8BA2B9] hover:text-white"><X size={11} /></button>
      </div>
      <div className={`${row ? "" : "mt-1.5"} ${tideClassName} rounded-lg bg-[#070F18]/55 px-2 py-1.5 text-[#C9DCEC] backdrop-blur-md`}>
        <TideCurve lat={focus.lat} lon={focus.lon} label={focus.name} moon testId="focus-tides" />
        <BestSwimTime lat={focus.lat} lon={focus.lon} testId="focus-best-swim" className="mt-1.5 border-t border-[#1E3A57]/70 pt-1.5" />
      </div>
      {user && (
        <div data-testid="focus-social" className="w-48 rounded-lg bg-[#070F18]/55 px-2 py-1.5 text-[#C9DCEC] backdrop-blur-md">
          <BeachWaves lat={focus.lat} lon={focus.lon} />
          <div className="mt-1.5 flex justify-end"><ShareTideCardButton place={focus} /></div>
        </div>
      )}
    </div>
  );
}
