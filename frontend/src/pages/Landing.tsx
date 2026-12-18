import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Anchor, Repeat2, Shell, Waves } from "lucide-react";
import { toast } from "sonner";
import { Logo } from "../components/Logo";
import { api } from "../lib/api";
import { signInWithFacebook, signInWithGoogle, useAuth } from "../lib/auth";
import { Dismissible, ShowHiddenLink } from "../components/Dismissible";
import { BeachSearch } from "../components/BeachSearch";
import { useFocusPlace } from "../lib/focusPlace";
import { nearestPhoto } from "../lib/geo";
import { loadBackgrounds, NextViewButton, RotatingBackground, useBackgrounds } from "../components/RotatingBackground";
import { usePageMeta } from "../lib/seo";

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

const AUTH_ERRORS: Record<string, string> = {
  facebook_cancelled: "Facebook sign-in was cancelled",
  facebook_expired: "That sign-in link expired, please try again",
  facebook_email_required: "Facebook didn't share an email address. Please allow email access, or continue with Google",
  facebook_already_linked: "This email is already linked to a different Facebook account",
  facebook_failed: "Facebook sign-in didn't go through, please try again",
};

function FacebookIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden fill="white">
      <path d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.8-4.7 4.54-4.7 1.31 0 2.68.24 2.68.24v2.97h-1.5c-1.5 0-1.96.93-1.96 1.89v2.26h3.33l-.53 3.49h-2.8V24C19.62 23.1 24 18.1 24 12.07z" />
    </svg>
  );
}

export default function Landing() {
  usePageMeta("Tide · tide times, short posts and lovely beaches", "Free tide times, high and low tides, sunrise, sunset, sea temperature, wave height and the best time to swim at beaches worldwide, plus short posts from people who love the coast.", "/");
  const { user } = useAuth();
  const focus = useFocusPlace();
  const { current, next, goTo, total } = useBackgrounds(!!focus);
  useEffect(() => {
    if (!focus) return;
    loadBackgrounds().then((list) => {
      const near = nearestPhoto(list, focus.lat, focus.lon);
      if (near) goTo(near.url);
    });
  }, [focus, goTo]);
  const [fbReady, setFbReady] = useState(false);

  useEffect(() => {
    api<{ configured: boolean }>("/auth/facebook/status").then((s) => setFbReady(s.configured)).catch(() => {});
    const err = new URLSearchParams(window.location.search).get("auth_error");
    if (err) {
      toast.error(AUTH_ERRORS[err] || "Sign-in didn't go through, please try again");
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);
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
            <span data-testid="landing-headline">{user ? "the sea is calling" : "the sea is calling you"}</span>
            {!user && (<><br /><span className="text-[#FF6B6B]" data-testid="join-the-tide">follow the tide</span></>)}
          </h1>
          <p className="tide-rise mt-6 max-w-lg text-base text-[#C9DCEC] sm:text-lg" style={{ animationDelay: "160ms" }}>
            tide times, short posts and lovely beaches
          </p>
          <div className="tide-rise mt-10 flex flex-col items-start gap-3" style={{ animationDelay: "240ms" }}>
            <button data-testid="google-signin-btn" onClick={signInWithGoogle} className="tide-btn flex items-center gap-3 rounded-full bg-[#F0F9FF] px-7 py-3.5 text-base font-semibold text-[#070F18] shadow-[0_0_40px_rgba(56,189,248,0.25)] hover:bg-white">
              <GoogleIcon /> continue with google
            </button>
            {fbReady && (
              <button data-testid="facebook-signin-btn" onClick={signInWithFacebook} className="tide-btn flex items-center gap-3 rounded-full bg-[#1877F2] px-7 py-3.5 text-base font-semibold text-white hover:bg-[#166FE5]">
                <FacebookIcon /> continue with facebook
              </button>
            )}
            <p className="text-xs text-[#8BA2B9]">one tap to swim, no passwords to remember</p>
          </div>
        </div>
        <Dismissible id="landing-features" label="the feature boxes">
        <div className="grid gap-px overflow-hidden rounded-2xl border border-[#1E3A57]/70 bg-[#1E3A57]/50 sm:mr-44 sm:grid-cols-4 lg:mr-[360px] 2xl:mr-0">
          {FEATURES.map(({ icon: Icon, title, text }, i) => (
            <div key={title} data-testid={`landing-feature-${title.replace(" ", "-")}`}
              role="button" tabIndex={0} aria-label={`${title}: sign in with google`} onClick={signInWithGoogle}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), signInWithGoogle())}
              className="tide-rise cursor-default flex flex-col items-start justify-start bg-[#0B1724]/85 p-5 text-left backdrop-blur-md" style={{ animationDelay: `${320 + i * 70}ms` }}>
              <span data-testid={`landing-feature-dim-${title.replace(" ", "-")}`} className="opacity-40">
                <Icon size={20} className="text-[#38BDF8]" />
                <span className="mt-3 block font-display font-semibold">{title}</span>
                <span className="mt-1 block text-sm text-[#8BA2B9]">{text}</span>
              </span>
            </div>
          ))}
        </div>
        </Dismissible>
      </div>
      <NextViewButton onNext={next} bg={current} total={total} />
      <div className="fixed left-1/2 top-20 z-30 -translate-x-1/2 sm:top-6">
        <Dismissible id="landing-beach-search" label="beach search"><BeachSearch /></Dismissible>
      </div>
      <nav className="fixed bottom-1.5 left-6 z-20 flex gap-4 font-mono text-[10px] text-[#8BA2B9] opacity-30 transition-opacity duration-300 hover:opacity-100 focus-within:opacity-100 sm:bottom-8 sm:left-10" data-testid="landing-footer-links">
        <Link to="/map" data-testid="landing-map-link" className="hover:text-[#F0F9FF]">coast map</Link>
        <Link to="/beaches" data-testid="landing-beaches-link" className="hover:text-[#F0F9FF]">beaches</Link>
        <Link to="/privacy" data-testid="landing-privacy-link" className="hover:text-[#F0F9FF]">privacy</Link>
        <Link to="/data-deletion" data-testid="landing-data-deletion-link" className="hover:text-[#F0F9FF]">data deletion</Link>
        <a href="https://eigengrau.life/" target="_blank" rel="noopener noreferrer" data-testid="landing-eigengrau-link" className="hover:text-[#F0F9FF]">eigengrau</a>
        <ShowHiddenLink className="hover:text-[#F0F9FF]" />
      </nav>
    </div>
  );
}
