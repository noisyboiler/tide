export const LogoMark = ({ size = 30 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden>
    <path d="M1.5 23 5 15.5l2.2 2 3.6-8.3 2.6 4 2.2-3.2 3.4 6.5 1.6-1.4L24 21.5" fill="#2B4A68" stroke="#C9DCEC" strokeWidth="1.6" strokeLinejoin="miter" />
    <path d="M13.2 13.4l1.6 1.8M8.6 14.2l1 1.6" stroke="#C9DCEC" strokeWidth="1.1" strokeLinecap="square" opacity=".55" />
    <path d="M17 24.5c1.2-5.6 4.6-8.8 8.6-8.8 2.6 0 4.4 1.3 5.4 3.4-2.2-.9-4.6-.3-5.8 1.6l2.2.2-3.4 1.6" stroke="#38BDF8" strokeWidth="3" strokeLinejoin="miter" strokeLinecap="square" />
    <path d="M1.5 28.5l3-2.6 3 2.6 3-2.6 3 2.6 3-2.6 3 2.6 3-2.6 3 2.6 3-2.6" stroke="#14B8A6" strokeWidth="2.6" strokeLinejoin="miter" strokeLinecap="square" />
  </svg>
);

export function Logo({ withText = true, size = 30 }: { withText?: boolean; size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5" data-testid="tide-logo">
      <span className="relative inline-flex">
        <LogoMark size={size} />
        <span className="absolute -right-0.5 top-0 h-2 w-2 rounded-full bg-[#FF6B6B] shadow-[0_0_10px_#FF6B6B]" />
      </span>
      {withText && (
        <span className="font-display text-2xl font-black uppercase tracking-[0.14em] text-[#F0F9FF] [text-shadow:2px_2px_0_#0B1724,0_0_1px_#C9DCEC]">tide</span>
      )}
    </span>
  );
}
