# Tide: a sea-themed social network

A short-post social network in the style of X (formerly Twitter), rebranded around the sea.
People post short "Waves", follow each other, and scroll a feed with an ocean look and language throughout.

## Who it's for
- People who love the sea: sailors, surfers, divers, beach-goers, marine-life fans and coastal communities.
- Anyone who wants an X-style feed with a calmer, ocean-inspired brand.

## Core features and experience
- **Sign in with Google**: one tap to join; a profile is created on first sign-in.
- **Profiles**: display name, handle, short bio, profile picture and a cover image; counts for Waves, followers and following.
- **Waves (posts)**: up to 280 characters, with an optional photo.
- **Feed** with two tabs:
  - "Open Sea": latest Waves from everyone.
  - "My Harbor": Waves from people you follow.
- **Reactions**: like ("Shell"), repost ("Ripple"), and reply ("Echo"), with live counts.
- **Threads**: open a Wave to see it with its replies.
- **Follow / unfollow** from any profile.
- **Search**: find people by name or handle, and Waves by word or #hashtag.
- **Delete** your own Waves.

## User flow
1. Visitor lands on a sea-themed welcome page and signs in with Google.
2. First time: picks a handle and can add a bio and photo.
3. Lands on the feed, posts a Wave, and browses Open Sea.
4. Opens profiles, follows people; their Waves then appear in My Harbor.
5. Likes, reposts and replies; opens a Wave to read the full thread.

## UI/UX feel
- Ocean palette: deep navy and teal backgrounds, foam-white text, coral accents.
- Familiar X-style three-column layout on desktop (navigation, feed, search/suggestions), single column with bottom navigation on mobile.
- Subtle wave and tide motion on buttons, loading states and page transitions.
- Sea vocabulary throughout (Wave, Ripple, Echo, Shell, Harbor) while staying instantly understandable.

## Implementation phases
**Phase 1 – MVP (built now)**
Google sign-in, profiles with photos, posting Waves with an optional photo, Open Sea and My Harbor feeds, likes, reposts, replies, threads, follow/unfollow, search, delete own Waves.

**Phase 2**
Notifications (new followers, likes, replies), bookmarks, trending hashtags, quote-reposts, edit profile handle.

**Phase 3**
Direct messages, communities ("Reefs") around topics like surfing or diving, moderation and reporting tools, admin area.

## Assumptions
- "X" means the social network formerly called Twitter; "C" means the sea, so the brand is ocean-themed.
- Brand name is "Tide" (easy to rename later).
- Sign-in is Google only, managed by Emergent; no passwords stored.
- Photo uploads in posts and profiles are included and stored in Emergent cloud storage (usage billed to your Emergent balance).
- No AI features, no paid features and no admin roles in the first version.
- All accounts are public; anyone signed in can see every Wave.
- Post limit is 280 characters and one photo per Wave.
- Backend is written in Python and the frontend in TypeScript, as requested.
