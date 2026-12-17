export function Logo({ withText = true, size = 30 }: { withText?: boolean; size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5" data-testid="tide-logo">
      <span className="relative inline-flex">
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden>
          <path d="M3 18c3.5 0 3.5-3 7-3s3.5 3 7 3 3.5-3 7-3 3.5 3 5 3" stroke="#38BDF8" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M3 24c3.5 0 3.5-3 7-3s3.5 3 7 3 3.5-3 7-3 3.5 3 5 3" stroke="#14B8A6" strokeWidth="2.6" strokeLinecap="round" opacity=".7" />
          <path d="M9 12c1-4.5 4-7 8-7 3 0 5.5 1.6 6.5 4.2-2.6-1-5.6-.3-7.3 1.8" stroke="#F0F9FF" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
        <span className="absolute -right-0.5 top-0 h-2 w-2 rounded-full bg-[#FF6B6B] shadow-[0_0_10px_#FF6B6B]" />
      </span>
      {withText && <span className="font-display text-2xl font-bold tracking-tight text-[#F0F9FF]">tide</span>}
    </span>
  );
}
