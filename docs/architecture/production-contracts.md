# LOOP production frontend and backend contracts

This document describes the Supabase and client contracts used by the production frontend refactor. It keeps future screen work aligned with the database rather than introducing local-only behavior.

## Runtime and authentication

- The React Native app uses Expo Router and Supabase Auth.
- Supabase JS manages session persistence and token refresh. REST/auth requests have a 20-second timeout; Realtime uses its own WebSocket lifecycle.
- Authenticated data access is protected by Row Level Security (RLS). Client code must never contain the service-role key. Security-definer RPCs are intentionally callable by authenticated users for validated server-side writes and aggregate reads; they revoke public/anonymous execution, use fixed search paths, and enforce caller or membership checks. Supabase's leaked-password protection is currently disabled and must be enabled in Auth security settings before public release.
- lib/supabase.ts reads EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY.

## Social and feed contracts

| Table / RPC | Purpose |
|---|---|
| profiles, follows | Public profile information and follow graph. |
| posts | User-authored posts, audience (everyone or followers), and media metadata. |
| post_bookmarks | Per-user saved posts. |
| post_reposts | Reposts and optional quote text. Writes go through repost_post. |
| content_reports, user_blocks, user_mutes | Moderation reports and account controls. |
| user_interests | Onboarding interests used only when personalization consent is enabled. |
| user_privacy_preferences | Consent and privacy controls. |

Feed reads use cursor pagination ordered by creation time. The For You feed ranks items within each fetched page using saved interests only when personalization_enabled is true; Latest and Following remain chronological. Muted and blocked accounts are filtered before display and enforced by relevant RLS policies.

create_post_with_poll creates the post, media metadata, and poll options atomically. Text-only, media-only, and poll-only posts are supported. Poll options are limited to 2–8 entries.

Poll vote details are not directly selectable by clients. get_poll_results(uuid[]) returns aggregate option counts and the signed-in viewer's selected option. vote_on_poll(uuid, uuid) validates visibility and poll state before recording a vote.

## Messaging contracts

| Table / RPC | Purpose |
|---|---|
| conversations, conversation_members | Direct and group conversations; per-user read and pin state. |
| messages | Idempotent messages keyed by client_message_id. |
| message_receipts | Delivered/read receipt state. |
| typing_states | Short-lived realtime typing presence. |
| send_message | Authenticated, idempotent message creation. |

lib/messaging.ts owns inbox, thread, message-send, read, typing, and pin adapters. Supabase Realtime subscriptions listen for new messages and typing/receipt changes.

Failed sends are stored in SQLite pending_messages, including the creating user_id. Queue reads are always scoped to the active account. On app resume, queued sends are retried with the original client message ID so a network retry cannot create duplicate messages. Chat caches are keyed by both account and conversation.

conversation_members client updates are limited to last_read_at and pinned_at; role and membership changes are server-controlled.

## Community contracts

| Table / RPC | Purpose |
|---|---|
| communities, community_members | Open/private communities and membership roles/status. |
| community_invites | Single-use or limited-use invite tokens with expiry support. |
| join_community, request_community_membership | Open join and private/moderated request flows. |
| review_community_membership, leave_community | Moderator review and safe member departure. |
| create_community_invite, redeem_community_invite | Invite creation and redemption. |
| get_community_member_counts | Privacy-aware member counts. |

Open communities use Join. Private/moderated communities use Request. Membership updates are performed through RPCs rather than direct client updates. Owners cannot leave while they are the only active owner.

## Stories

stories stores 24-hour media posts and an optional community_id. Stories are visible to the author, followed viewers, or members of the selected community. Muted and blocked accounts are excluded. story_views records permitted views.

## Media storage

Uploads use Supabase Storage signed upload URLs through lib/media.ts.

- loop-post-media: post images and profile avatars (public URLs).
- loop-post-audio: post audio (public URLs).
- loop-voice: private voice notes, played through short-lived signed URLs.

Image selection uses Expo Image Picker compression settings. Aspect-ratio metadata is preserved for feed, composer, profile, and chat previews. Voice notes are stored privately and playback URLs expire.

## Notifications and push

In-app notifications are stored in notifications and delivered through Supabase Realtime. Event adapters request actor-scoped notification IDs using get_actor_notification_ids; they then invoke the send-push Edge Function.

The deployed send-push function:
1. verifies the caller's Supabase JWT;
2. confirms the caller created the notification;
3. checks the recipient's block/mute filters;
4. loads the recipient's registered device tokens;
5. sends Expo Push messages with entity IDs for deep-link routing.

Device tokens are stored in push_tokens under the authenticated user. The client requires an EAS project ID before it can register an Expo push token. Android remote push also requires FCM v1 credentials and an installed development/production build; Expo Go is not the remote-push test target for this SDK.

## Appearance and local cache

user_appearance_preferences stores appearance mode, accent theme, and font preset per user. Semantic tokens are centralized in src/constants/theme.ts; shared text primitives apply the selected font in overlays and modal surfaces.

SQLite stores feed/thread caches, local drafts, and queued messages. Cache keys containing user data are account-scoped. Expired cache entries are cleared when a session becomes active.

## Operational requirements before public release

- Link the Expo app to an EAS project and add its projectId to Expo config.
- Configure Android FCM v1 credentials in EAS (and APNs credentials if shipping iOS).
- Build and test an installable development/production binary; verify notification taps from foreground, background, and cold-start states.
- Run end-to-end tests using separate accounts for direct chats, groups, block/mute, private community requests, invites, story visibility, polls, and offline retries.
- Review the Privacy Policy and Terms of Service with appropriate legal counsel before public distribution. Code and database migrations do not constitute legal approval.
