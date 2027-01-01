# LOOP Moderation Review Queue — Stage 3

**Branch:** \`feature/loop-moderation-review-queue\`  
**Base:** \`feature/loop-ai-foundation\`  
**Status:** Backend and admin UI implemented; migration and functions not deployed  
**Scope:** Human review of reports targeting public, global posts only

## Included

- A service-role-only database RPC lists open/reviewing reports joined to their posts.
- The database query itself enforces \`target_type = 'post'\`, \`audience = 'everyone'\`, and \`community_id IS NULL\`.
- The queue returns report ID, reason/details, report time, post ID/text/tag and post creation time. It does not return reporter identity.
- A moderator-authenticated Edge Function exposes bounded pagination and human decisions.
- Decisions are limited to \`resolved\` or \`dismissed\`, require a rationale, and are recorded in a private append-only audit table.
- The decision RPC independently verifies the actor's active platform moderator/admin registry entry.
- Decision writes lock the report and post rows, re-check public visibility, and only update the report status. They do not delete posts, suspend accounts, change access, or apply penalties.
- Strict request validation and Deno tests cover page limits, cursor pairing, UUIDs, supported decisions and rationale length.

## Excluded by design

- Direct messages, comments, profiles, communities, follower-only posts and all community-scoped posts.
- Private community content, even if a report points to a post that a moderator might otherwise be able to view.
- AI classification and provider calls. This stage is a human-only review queue; it does not transmit user content to Groq or another provider.
- Automated moderation actions, post deletion, user bans, financial changes or entitlement changes.
- Production deployment; the admin UI is committed but remains unavailable until the backend migration and Edge Functions are deployed.

## Authorization and data flow

1. The Edge Function validates the signed-in user with Supabase Auth.
2. It checks the server-managed \`loop_moderators\` registry for an active \`moderator\` or \`admin\` role.
3. Queue listing invokes a service-role-only RPC that joins reports to posts and filters to public global posts in SQL before returning content.
4. Decisions pass the authenticated actor ID to a second service-role-only RPC. That RPC locks the moderator registry row against concurrent revocation, then locks the report/post, verifies the post is still public, updates only the report status, and writes an audit row atomically.
5. If the report is closed, missing, or its post is no longer public, the decision returns a conflict and makes no change.

The client cannot submit post text as the source of truth. It can submit only a report UUID and a bounded decision/rationale. The server retrieves the actual post text from the database.

## Database integration tests

The pgTAP suite at `supabase/tests/loop_public_post_review_queue_test.sql` creates disposable fixture users, posts, community content and reports inside a transaction, then rolls everything back. It checks:

- Service-role-only access to both RPCs and the queue response's omission of reporter identity.
- Inclusion of a public global post and exclusion of follower-only, community-scoped, private-community and message reports.
- Rejection of non-moderators and revoked moderators.
- Atomic report status and audit-row recording, including moderator identity and rationale.
- Rejection of duplicate decisions and decisions against follower-only posts.

The GitHub Actions workflow `.github/workflows/moderation-database.yml` runs this suite against an ephemeral Supabase PostgreSQL 17 image. It first creates a small, data-free schema baseline in `supabase/tests/fixtures/loop_public_post_review_queue_baseline.sql`, then applies only the review-queue migration and runs this pgTAP suite. No hosted Supabase project, production data, or paid database branch is used.

This is a focused integration harness for the migration's table contracts, SQL permissions, public-post filtering, decisions and audit writes. It is not a full replay of LOOP's migration history or a complete Supabase Auth stack; the baseline intentionally models only the tables this feature uses. A full-history migration test and two-session concurrency test remain separate work.

Concurrent transaction/lock behavior still requires a two-session integration test; the pgTAP suite verifies the single-transaction authorization and decision invariants.

## Live project status

- The sole existing LOOP account has an active, audited platform \`admin\` assignment in \`public.loop_moderators\`.
- The moderator registry migration is applied to the connected project.
- This stage's review-queue migration is committed in this branch but **not applied**.
- The review Edge Function is committed but **not deployed**.
- No AI provider keys, internal tokens, or content-processing settings were changed.
- The AI control-plane migration remains unapplied and the AI gateway remains synthetic-only.

## Required verification before deployment

- Run CI and review the migration on a disposable/staging database.
- Run Supabase security advisors and verify grants/RLS on the private audit table and RPCs.
- Add integration tests against a disposable Supabase database for public-post filtering, private/follower/community exclusion, concurrent decisions, revoked moderators and audit atomicity.
- Confirm the deployed function has the required current Supabase secret-key environment.
- Deploy only after explicit approval. Keep AI content processing disabled until a second approved provider, quota/fallback policy and privacy review are complete.
