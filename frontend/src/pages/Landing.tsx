import { Anchor, Repeat2, Shell, Waves } from "lucide-react";
import { Logo } from "../components/Logo";
import { signInWithGoogle, useAuth } from "../lib/auth";
import { NextViewButton, RotatingBackground, useBackgrounds } from "../components/RotatingBackground";

const FEATURES = [
  { icon: Waves, title: "waves", text: "say it in 280 characters, add a photo from the deck" },
  { icon: Shell, title: "shells", text: "collect the waves you love" },
  { icon: Repeat2, title: "ripples", text: "pass a good wave along to your crew" },
  { icon: Anchor, title: "my harbor", text: "a calm feed of the sailors you follow" },
];

function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.9z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z" />
    </svg>
  );
}

export default function Landing() {
  const { user } = useAuth();
  const { current, next, shuffle, paused, togglePause, position, total } = useBackgrounds();
  return (
    <div className="relative min-h-screen overflow-hidden bg-[#070F18] text-[#F0F9FF]" data-testid="landing-page">
      <RotatingBackground bg={current} />
      <div className="absolute inset-0 bg-gradient-to-r from-[#070F18] via-[#070F18]/85 to-[#070F18]/30" />
      <div className="grain absolute inset-0" />
      <div className="relative z-10 mx-auto flex min-h-screen max-w-6xl flex-col px-6 pb-32 pt-8 sm:px-10 sm:pb-44">
        <Logo />
        <div className="flex flex-1 flex-col justify-center py-16">
          <p className="tide-rise mb-5 font-mono text-xs tracking-[0.3em] text-[#38BDF8]">the social sea</p>
          <h1 className="tide-rise max-w-3xl font-display text-5xl font-bold leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl" style={{ animationDelay: "80ms" }}>
            the sea is talking
            {!user && (<><br /><span className="text-[#FF6B6B]" data-testid="join-the-tide">follow the tide</span></>)}
          </h1>
          <p className="tide-rise mt-6 max-w-lg text-base text-[#C9DCEC] sm:text-lg" style={{ animationDelay: "160ms" }}>
            short posts, quick replies and a feed of the people you follow, made for sailors, surfers, divers and anyone who loves the coast
          </p>
          <div className="tide-rise mt-10 flex flex-col items-start gap-3" style={{ animationDelay: "240ms" }}>
            <button data-testid="google-signin-btn" onClick={signInWithGoogle} className="tide-btn flex items-center gap-3 rounded-full bg-[#F0F9FF] px-7 py-3.5 text-base font-semibold text-[#070F18] shadow-[0_0_40px_rgba(56,189,248,0.25)] hover:bg-white">
              <GoogleIcon /> continue with google
            </button>
            <p className="text-xs text-[#8BA2B9]">one tap to join, no passwords to remember</p>
          </div>
        </div>
        <div className="grid gap-px overflow-hidden rounded-2xl border border-[#1E3A57]/70 bg-[#1E3A57]/50 sm:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, text }, i) => (
            <div key={title} className="tide-rise bg-[#0B1724]/85 p-5 backdrop-blur-md" style={{ animationDelay: `${320 + i * 70}ms` }}>
              <Icon size={20} className="text-[#38BDF8]" />
              <p className="mt-3 font-display font-semibold">{title}</p>
              <p className="mt-1 text-sm text-[#8BA2B9]">{text}</p>
            </div>
          ))}
        </div>
      </div>
      <NextViewButton onNext={next} onShuffle={shuffle} onTogglePause={togglePause} paused={paused} bg={current} position={position} total={total} />
    </div>
  );
}
