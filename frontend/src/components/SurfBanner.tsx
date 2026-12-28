import { useLocation } from "react-router-dom";
import { nudeMode } from "../lib/secret";
import { CommonsCarousel, HugeWaves } from "./HugeWaves";
import { SkinnyDips, StudlandTreat } from "./StudlandTreat";
import { NudeVideos } from "./NudeVideos";

export function SurfBanner() {
  const { pathname } = useLocation();
  if (pathname === "/map") return null;
  if (nudeMode() && pathname.startsWith("/beach/")) return null;
  if (nudeMode()) return <div className="bg-[#070F18] px-4 pb-24 pt-6 sm:px-10 md:pb-10"><div className="mx-auto mb-6 max-w-6xl"><SkinnyDips auto /></div><NudeVideos /></div>;
  return (
    <div className="bg-[#070F18] px-4 pb-24 pt-6 sm:px-10 md:pb-10">
      {pathname === "/" && <div className="mx-auto mb-6 max-w-6xl"><HugeWaves /></div>}
      <div className="mx-auto max-w-6xl"><CommonsCarousel endpoint="/surf-images" label="surfing around the world" testId="surf-banner" className="mt-0" /></div>
      <StudlandTreat />
    </div>
  );
}
