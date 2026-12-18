import { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Logo } from "../components/Logo";
import { usePageMeta } from "../lib/seo";

const UPDATED = "December 18, 2026";
const CONTACT = "noisyboiler@googlemail.com";

function LegalShell({ title, children, testId }: { title: string; children: ReactNode; testId: string }) {
  return (
    <div className="min-h-screen bg-[#070F18] px-6 py-10 text-[#F0F9FF]" data-testid={testId}>
      <div className="mx-auto max-w-2xl">
        <Link to="/" aria-label="Back to Tide"><Logo /></Link>
        <h1 className="mt-10 font-display text-4xl font-bold tracking-tight">{title}</h1>
        <p className="mt-2 font-mono text-xs text-[#577390]">Last updated {UPDATED}</p>
        <div className="legal mt-8 space-y-5 text-[15px] leading-relaxed text-[#C9DCEC]">{children}</div>
        <p className="mt-12 flex gap-4 border-t border-[#1E3A57] pt-6 text-xs text-[#577390]">
          <Link to="/privacy" className="hover:text-[#F0F9FF]">Privacy policy</Link>
          <Link to="/data-deletion" className="hover:text-[#F0F9FF]">Data deletion</Link>
          <Link to="/" className="hover:text-[#F0F9FF]">Back to Tide</Link>
          <Link to="/sitemap" data-testid="legal-sitemap-link" className="hover:text-[#F0F9FF]">Site map</Link>
          <a href="mailto:noisyboiler@googlemail.com" data-testid="legal-contact-link" className="hover:text-[#F0F9FF]">contact: noisyboiler@googlemail.com</a>
        </p>
      </div>
    </div>
  );
}

const H = ({ children }: { children: ReactNode }) => <h2 className="pt-3 font-display text-xl font-semibold text-[#F0F9FF]">{children}</h2>;

export function PrivacyPage() {
  usePageMeta("Privacy policy · Tide", "How Tide handles your account, posts, photos, location and analytics cookies.", "/privacy");
  return (
    <LegalShell title="Privacy policy" testId="privacy-page">
      <p>Tide shows tide times, beaches and coastal photos for people who love the sea. This policy explains what information Tide collects, how it is used, and the choices you have. Questions? Email <a href={`mailto:${CONTACT}`} className="text-[#38BDF8] hover:underline">{CONTACT}</a>.</p>
      <H>Sign-in has closed</H>
      <p>Since 18 December 2026 Tide has no sign-in and you can use it without an account. Accounts made before then (with Google or Facebook) can no longer be opened. Their information, listed under "Former accounts" below, stays stored but is not shown to anyone, and no more emails are sent to them. To have yours deleted, see the <Link to="/data-deletion" className="text-[#38BDF8] hover:underline">data deletion page</Link>.</p>
      <H>Former accounts</H>
      <p>For accounts made before sign-in closed, Tide still stores:</p>
      <ul className="list-disc space-y-2 pl-5">
        <li><b>Account information</b> from the sign-in service you choose (Google or Facebook): your name, email address and profile picture. Tide never sees your Google or Facebook password.</li>
        <li><b>Your profile</b>: your @handle, display name, bio, profile photo and cover image.</li>
        <li><b>What you post and do</b>: your Waves (posts) and Echoes (replies), photos you upload, Shells (likes), Ripples (reposts), saved Waves, and who you follow. Also your favourite scenes, pinned tide spots (place names and their map position) and private notes.</li>
        <li><b>Instagram, if you connect it</b>: your Instagram username and an access token so Tide can show you your own Instagram posts. The token is stored encrypted and is only used to load your posts or share one when you ask.</li>
      </ul>
      <H>What Tide collects when you visit</H>
      <ul className="list-disc space-y-2 pl-5">
        <li><b>Your choices on your own device</b>: your browser remembers your landing-page photo position and pause choice on your own device.</li>
        <li><b>Your location, only if you allow it</b>: your browser shares an approximate position (rounded to about 10 km for the map and tides, and about 1 km to spell out the name of your town) so Tide can show where you are and find tides near you. It stays in your browser and Tide never stores it. To look up tide times and spell out the place name, that rounded position is sent to Tide's server and, from your browser, to the free place-name service BigDataCloud. If you tap your nearest beach, Tide's server asks OpenStreetMap's beach search (Photon or Nominatim) for beaches near that rounded position.</li>
        <li><b>Beach searches</b>: what you type in the beach search is sent to Tide's server, which asks OpenStreetMap's beach search for matches. Beaches found this way get their own public Tide page with their name and map position. Your search is not linked to your account.</li>
        <li><b>Analytics through Google Tag Manager</b>: Tide uses Google Tag Manager to load measurement tags, such as Google Analytics, that help us understand how Tide is used. These tags may set cookies and collect information about your visit: the pages you view, your browser and device, an approximate location worked out from your IP address, and a few moments in Tide, such as searching for a beach, choosing one, visiting or sharing a beach page, joining Tide or sharing a tide card. We send the beach name with these moments but never your name, email address or handle. Google processes this information under <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer" className="text-[#38BDF8] hover:underline">its own privacy policy</a>. You can block these cookies in your browser settings or with Google's <a href="https://tools.google.com/dlpage/gaoptout" target="_blank" rel="noreferrer" className="text-[#38BDF8] hover:underline">Analytics opt-out add-on</a>, and Tide still works without them.</li>
      </ul>
      <H>How we use it</H>
      <ul className="list-disc space-y-2 pl-5">
        <li>To show tide times, beaches and conditions for the places you look up.</li>
        <li>To understand how Tide is used and make it better, through the analytics described above.</li>
        <li>We do not sell your information and we do not use it to target ads at you.</li>
      </ul>

      <H>Services we rely on</H>
      <p>Tide is hosted on Emergent, which also provides sign-in, photo storage and email delivery. Google provides Google Tag Manager and the analytics it loads. Weather, tide and sea data come from Open-Meteo, and beach and map data from OpenStreetMap. Google and Meta (Facebook and Instagram) handle sign-in and the Instagram connection under their own privacy policies. Landing-page and cover photos are from Wikimedia Commons and are credited to their photographers.</p>
      <H>Keeping and deleting your data</H>
      <p>Former account information is kept until you ask for it to be deleted; see the <Link to="/data-deletion" className="text-[#38BDF8] hover:underline">data deletion page</Link>.</p>
      <H>Children</H>
      <p>Tide is not intended for children under 13.</p>
      <H>Changes</H>
      <p>If we change this policy we will update the date above.</p>
    </LegalShell>
  );
}

export function DataDeletionPage() {
  usePageMeta("Delete your data · Tide", "How to ask for your old Tide account and everything you shared to be deleted.", "/data-deletion");
  return (
    <LegalShell title="Delete your data" testId="data-deletion-page">
      <p>Tide no longer has sign-in: since 18 December 2026 nobody can sign in, and accounts made before then can no longer be opened. Their data is kept stored but is not shown to anyone.</p>
      <H>How to have your old account deleted</H>
      <ol className="list-decimal space-y-2 pl-5">
        <li>Email <a data-testid="data-deletion-email" href={`mailto:${CONTACT}?subject=${encodeURIComponent("Delete my Tide account")}`} className="text-[#38BDF8] hover:underline">{CONTACT}</a> with the subject <b>Delete my Tide account</b>.</li>
        <li>Send it from the email address you used to join Tide (your Google or Facebook email), and include your @handle if you remember it.</li>
        <li>We will delete your account and reply to confirm, normally within 30 days.</li>
      </ol>
      <H>What gets deleted</H>
      <ul className="list-disc space-y-2 pl-5">
        <li>Your name, email address, @handle, bio, profile photo and cover image.</li>
        <li>All your Waves and Echoes, and the photos you uploaded.</li>
        <li>Your Shells, Ripples, saved Waves, follows, notifications, email settings and your Instagram connection.</li>
      </ul>
      <p>Deletion can't be undone.</p>
      <H>Facebook and Instagram</H>
      <p>To also remove Tide from your Facebook or Instagram settings, go to Facebook → Settings → <b>Apps and websites</b> (or Instagram → Settings → <b>Apps and websites</b>) and remove Tide.</p>
    </LegalShell>
  );
}
