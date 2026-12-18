import { ReactNode, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { api, errMsg } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Logo } from "../components/Logo";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { usePageMeta } from "../lib/seo";

const UPDATED = "December 18, 2026";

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
      <p>Tide is a social network for people who love the sea. This policy explains what information Tide collects, how it is used, and the choices you have.</p>
      <H>What we collect</H>
      <ul className="list-disc space-y-2 pl-5">
        <li><b>Account information</b> from the sign-in service you choose (Google or Facebook): your name, email address and profile picture. Tide never sees your Google or Facebook password.</li>
        <li><b>Your profile</b>: your @handle, display name, bio, profile photo and cover image.</li>
        <li><b>What you post and do</b>: your Waves (posts) and Echoes (replies), photos you upload, Shells (likes), Ripples (reposts), saved Waves, and who you follow. Also your favourite scenes, pinned tide spots (place names and their map position) and private notes.</li>
        <li><b>Instagram, if you connect it</b>: your Instagram username and an access token so Tide can show you your own Instagram posts. The token is stored encrypted and is only used to load your posts or share one when you ask.</li>
        <li><b>A sign-in cookie</b> that keeps you signed in for up to 7 days. Your browser also remembers your landing-page photo position and pause choice on your own device.</li>
        <li><b>Your location, only if you allow it</b>: your browser shares an approximate position (rounded to about 10 km for the map and tides, and about 1 km to spell out the name of your town) so Tide can show where you are and find tides near you. It stays in your browser and Tide never stores it. To look up tide times and spell out the place name, that rounded position is sent to Tide's server and, from your browser, to the free place-name service BigDataCloud. If you tap your nearest beach, Tide's server asks OpenStreetMap's beach search (Photon or Nominatim) for beaches near that rounded position.</li>
        <li><b>Beach searches</b>: what you type in the beach search is sent to Tide's server, which asks OpenStreetMap's beach search for matches. Beaches found this way get their own public Tide page with their name and map position. Your search is not linked to your account.</li>
        <li><b>Analytics through Google Tag Manager</b>: Tide uses Google Tag Manager to load measurement tags, such as Google Analytics, that help us understand how Tide is used. These tags may set cookies and collect information about your visit: the pages you view, your browser and device, an approximate location worked out from your IP address, and a few moments in Tide, such as searching for a beach, choosing one, visiting or sharing a beach page, joining Tide or sharing a tide card. We send the beach name with these moments but never your name, email address or handle. Google processes this information under <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer" className="text-[#38BDF8] hover:underline">its own privacy policy</a>. You can block these cookies in your browser settings or with Google's <a href="https://tools.google.com/dlpage/gaoptout" target="_blank" rel="noreferrer" className="text-[#38BDF8] hover:underline">Analytics opt-out add-on</a>, and Tide still works without them.</li>
      </ul>
      <H>How we use it</H>
      <ul className="list-disc space-y-2 pl-5">
        <li>To run Tide: show your profile and Waves, build your feeds and notifications, and let others follow and reply to you.</li>
        <li>To send email you can switch off: alerts when someone follows you or echoes your Wave, and a weekly Sunday digest. Turn either off any time on your Notifications page.</li>
        <li>To understand how Tide is used and make it better, through the analytics described above.</li>
        <li>We do not sell your information and we do not use it to target ads at you.</li>
      </ul>
      <H>What others can see</H>
      <p>Tide is public to signed-in members: your profile, Waves, Echoes, followers and following can be seen by other members. Your email address, saved Waves (Treasure Chest), notifications and Instagram connection are private to you.</p>
      <H>Services we rely on</H>
      <p>Tide is hosted on Emergent, which also provides sign-in, photo storage and email delivery. Google provides Google Tag Manager and the analytics it loads. Weather, tide and sea data come from Open-Meteo, and beach and map data from OpenStreetMap. Google and Meta (Facebook and Instagram) handle sign-in and the Instagram connection under their own privacy policies. Landing-page and cover photos are from Wikimedia Commons and are credited to their photographers.</p>
      <H>Keeping and deleting your data</H>
      <p>We keep your information while your account is active. You can delete your account and personal data at any time; see the <Link to="/data-deletion" className="text-[#38BDF8] hover:underline">data deletion page</Link>. You can also disconnect Instagram at any time from the Instagram window in Tide.</p>
      <H>Children</H>
      <p>Tide is not intended for children under 13.</p>
      <H>Changes</H>
      <p>If we change this policy we will update the date above.</p>
    </LegalShell>
  );
}

export function DataDeletionPage() {
  usePageMeta("Delete your data · Tide", "How to delete your Tide account and everything you have shared.", "/data-deletion");
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    setConfirm(false);
    setBusy(true);
    try {
      await api("/me", { method: "DELETE" });
      setUser(null);
      toast.success("Your account and data have been deleted");
      navigate("/", { replace: true });
    } catch (e) {
      toast.error(errMsg(e));
      setBusy(false);
    }
  };

  return (
    <LegalShell title="Delete your data" testId="data-deletion-page">
      <p>You can delete your Tide account and personal data yourself at any time. This works the same whether you signed up with Google or Facebook.</p>
      <H>How to delete your account</H>
      <ol className="list-decimal space-y-2 pl-5">
        <li>Sign in to Tide with the account you want to delete.</li>
        <li>Open this page: it's linked at the bottom of the Tide landing page and the sidebar, or go to <code className="text-[#38BDF8]">tide.cool/data-deletion</code>.</li>
        <li>Tap <b>Delete my account</b> and confirm.</li>
      </ol>
      <div className="rounded-2xl border border-[#1E3A57] bg-[#0B1724] p-5">
        {user ? (
          <>
            <p className="text-sm">Signed in as <b>@{user.handle || user.name}</b>.</p>
            <button data-testid="delete-account-btn" disabled={busy} onClick={() => setConfirm(true)}
              className="tide-btn mt-4 rounded-full bg-red-500 px-6 py-2.5 text-sm font-semibold text-white hover:bg-red-600 disabled:opacity-50">
              {busy ? "Deleting…" : "Delete my account"}
            </button>
          </>
        ) : (
          <p className="text-sm" data-testid="data-deletion-signin-hint">
            <Link to="/" className="text-[#38BDF8] hover:underline">Sign in</Link> first, then come back to this page to delete your account.
          </p>
        )}
      </div>
      <H>What gets deleted</H>
      <ul className="list-disc space-y-2 pl-5">
        <li>Your name, email address, @handle, bio, profile photo and cover image.</li>
        <li>All your Waves and Echoes, and the photos you uploaded, are removed from Tide.</li>
        <li>Your Shells, Ripples, saved Waves, follows, notifications, email settings and your Instagram connection.</li>
        <li>You are signed out everywhere.</li>
      </ul>
      <p>Deletion takes effect immediately and can't be undone. If you sign in again later, a brand-new empty account is created.</p>
      <ConfirmDialog open={confirm} onOpenChange={setConfirm} title="Delete your Tide account?"
        body="Your profile, Waves, photos, follows and settings will be removed straight away. This can't be undone." confirmLabel="Delete my account" onConfirm={remove} />
      <H>Facebook and Instagram</H>
      <p>Deleting your Tide account also removes the Facebook and Instagram links stored by Tide. To also remove Tide from your Facebook or Instagram settings, go to Facebook → Settings → <b>Apps and websites</b> (or Instagram → Settings → <b>Apps and websites</b>) and remove Tide.</p>
    </LegalShell>
  );
}
