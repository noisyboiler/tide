import { BedDouble } from "lucide-react";

const AID = process.env.REACT_APP_BOOKING_AID || "";

export function BookingLink({ name, area, lat, lon, slug }: { name: string; area: string; lat: number; lon: number; slug: string }) {
  const q = new URLSearchParams({ ss: `${name}, ${area}`, latitude: lat.toFixed(5), longitude: lon.toFixed(5), order: "distance_from_search", ...(AID ? { aid: AID, label: `tide-${slug}` } : {}) });
  return (
    <a href={`https://www.booking.com/searchresults.html?${q}`} target="_blank" rel="sponsored noopener noreferrer" data-testid="beach-page-booking"
      title={AID ? "affiliate link: Tide may earn a commission if you book, at no extra cost to you" : "hotels and stays near this beach on Booking.com"}
      className="flex h-11 items-center gap-2 rounded-full border border-[#1E3A57] bg-[#0B1724]/80 px-4 text-sm font-semibold text-[#C9DCEC] transition-colors hover:border-[#60A5FA] hover:text-[#93C5FD]">
      <BedDouble size={15} /> stays nearby<span className="font-mono text-[10px] font-normal text-[#8BA2B9]">booking.com{AID ? " · ad" : ""}</span>
    </a>
  );
}
