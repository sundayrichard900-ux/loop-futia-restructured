# LOOP global platform feature integration

## Objective

Consolidate the existing feature work into a coherent global LOOP release candidate without merging into `main` or deploying production services.

This integration track is limited to product capabilities and operational foundations. Security and trust feature expansion is explicitly deferred at the product owner's direction. Existing access-control behaviour required for the current features must not be weakened or removed.

## Product boundaries

- LOOP is global; FUTIA is an early community, not an access boundary.
- Premium entitlements are account-level and independent of student or institutional status.
- No standalone conversational LOOP AI assistant.
- AI is limited to embedded platform intelligence: operational support, recommendations and platform-content classification workflows. Real user-content processing remains disabled until separately approved.
- Human approval remains required for high-impact platform actions.
- No production deployment, live migration, payment activation, paid resource creation or secret changes in this integration track.

## Existing implementation inventory

The following work exists in open pull requests and must be reviewed and consolidated rather than reimplemented:

| Area | Existing work | Current boundary |
| --- | --- | --- |
| Social core, profiles, feed, stories, media, messaging and community discovery | PR #2 | Large frontend/data-layer refactor; draft and unmerged |
| Inbox performance | PR #10 | Server-side inbox summary |
| Global search | PR #11 | People, posts and communities |
| Message history | PR #12 | Cursor pagination |
| Stories performance | PR #13 | Bounded newest-first fetch and batched signed URLs |
| Premium foundation | PR #14 | Entitlements only; no billing |
| Notification read state | PR #16 | Persist local state only after server success |
| Conversation read state | PR #17 | Server-side read RPC |
| Theme token reconciliation | PR #18 | Light/dark semantic tokens |
| Community discussions | PR #21 | Posts and member interactions |
| Community pins and polls | PR #23 and #24 | Discussion organization and voting |
| Community events | PR #32 | Events and RSVP |
| Community group chat | PR #33 | Membership-synced group conversation |
| Community insights | PR #34 | Aggregate community metrics |
| Community resources | PR #35 | Suggested and approved resource links |
| Notification preferences | PR #39 | Push category controls |

## Deferred by instruction

Do not add or expand the following in this track:
- Platform-wide moderation and trust workflows.
- Community moderation queues, moderator audit history, ownership-transfer tooling and additional member enforcement controls.
- Privacy policy/terms/legal review, age assurance, data export and other trust/legal work.
- Dependency remediation or security-hardening work as a standalone feature phase.

Do not remove existing access checks, RLS policies, block/mute enforcement, or privacy boundaries needed to keep already-built product features functioning.

## Integration sequence

1. Establish a stable application integration baseline from the production frontend branch.
2. Reconcile visual/theme changes before touching the shared main screen.
3. Consolidate messaging and notification improvements as one compatible set.
4. Integrate global search and the Premium entitlement foundation.
5. Integrate community discussions, polls, pins, events, group chat, insights and resources in their dependency order.
6. Integrate notification preferences and verify push-dispatch behaviour.
7. Review the AI foundation and provider-routing code separately. Keep real user-content inference disabled until data-use scope, provider credentials, budget limits and operational approval are explicitly settled.
8. Run the complete repository checks and produce a device/backend validation list. Keep all changes in draft PRs until reviewed.

## External inputs required before activation

- Android/iOS push delivery: EAS project configuration and platform push credentials.
- AI provider use: user-approved provider account/credentials and explicit approval for any real-content processing.
- Premium payments: payment provider, supported markets/currencies, pricing and billing/legal decisions.
- Production rollout: explicit approval after migration reconciliation, backup/recovery checks and device testing.

Until these inputs are supplied, code and test foundations may be prepared, but the corresponding live integrations must remain disabled.


## Community product features rebuilt independently

The community events, group chat, insights and resource-library product features are being implemented on the global-core integration branch without importing the stacked security/trust feature branches. Their product-level access checks rely on the existing community membership and role model. The implementation remains isolated in a draft pull request and is not deployed.
