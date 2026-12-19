const FISH = "M3 16c4.2-6.6 10.8-9.1 16.4-6.5 2.1 1 3.7 2.6 4.9 4.3L30 9.4v13.2l-5.7-4.4c-1.2 1.7-2.8 3.3-4.9 4.3C13.8 25.1 7.2 22.6 3 16z";

export const LogoMark = ({ size = 30 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden className="tide-fish overflow-visible">
    <defs>
      <linearGradient id="tide-fish" x1="3" y1="9" x2="30" y2="23" gradientUnits="userSpaceOnUse">
        <stop stopColor="#7DD3FC" />
        <stop offset="1" stopColor="#0EA5E9" />
      </linearGradient>
    </defs>
    <g className="tide-fish-body">
    <path d={FISH} fill="url(#tide-fish)" />
    <path d="M14.2 11.6c1.3 2.8 1.3 6 0 8.8" stroke="#070F18" strokeWidth="1.3" strokeLinecap="round" opacity=".35" />
    <path d="M5.6 17.6c2.3 1.5 4.7 1.5 7 0s4.7-1.5 7 0 3.6 1.2 4.6.4" stroke="#F0F9FF" strokeWidth="1.5" strokeLinecap="round" opacity=".85" />
    <circle cx="8.8" cy="14.4" r="1.45" fill="#070F18" />
    </g>
    <circle className="tide-bubble" cx="3.6" cy="8.6" r="1.6" fill="#FF6B6B" />
    <circle className="tide-bubble tide-bubble-2" cx="6.4" cy="5.4" r="1" fill="#FF6B6B" opacity=".6" />
  </svg>
);

export function Logo({ withText = true, size = 30 }: { withText?: boolean; size?: number }) {
  return (
    <span className="tide-logo inline-flex items-center gap-2.5" data-testid="tide-logo">
      <LogoMark size={size} />
      {withText && <span className="font-display text-2xl font-bold lowercase tracking-[0.04em] text-[#F0F9FF]">tide</span>}
    </span>
  );
}
