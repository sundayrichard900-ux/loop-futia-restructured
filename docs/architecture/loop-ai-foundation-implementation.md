# LOOP AI Foundation — Implementation Notes

**Branch:** feature/loop-ai-foundation  
**Status:** Isolated implementation scaffold; synthetic tests only  
**Provider:** Groq adapter implemented for evaluation; not approved for production traffic

## What is included

- A provider-neutral classification contract with strict label and output validation.
- A Groq adapter behind the shared provider interface.
- Request timeout, bounded input/output, structured JSON response handling and normalized provider errors.
- An internal Edge Function endpoint protected by a server-side internal token.
- A synthetic-only gate. The endpoint refuses all non-synthetic sources.
- A private operational migration defining a disabled-by-default AI control record, daily/monthly quota buckets and minimal usage metadata.
- Server-side quota checks and usage-event finalization in the gateway.
- Deno tests using mocked provider responses.
- CI checks for Edge Function type safety and contract tests.

## Deliberate limitations

This is not a production moderation system and must not receive real user content.

The endpoint requires the following server-side environment variables:

- **LOOP_AI_ENABLED** = true
- **LOOP_AI_SYNTHETIC_TESTS_ONLY** = true
- **LOOP_AI_INTERNAL_TOKEN**
- **LOOP_AI_GROQ_API_KEY**
- **LOOP_AI_GROQ_MODEL**
- Supabase project URL and server-side secret key, injected by Supabase

The database control record is disabled by default and must remain disabled until synthetic tests and provider checks are complete. The migration has been committed to this branch but has not been applied to the live Supabase project. No values are committed. No provider key or internal token has been created, requested, or deployed. The endpoint is not deployed.

The quota control includes a global kill switch, synthetic-only mode, approved-provider allowlist, global daily/monthly request ceilings, a task-level daily ceiling and metadata-only usage events. The counters are serialized through a locked control row to avoid concurrent requests exceeding configured limits.

Provider fallback is not implemented. Moderator authorization is also not implemented. These are required before production use. In particular, the current content_reports policies allow users to submit and read their own reports; they do not establish a trusted moderator role. A production workflow must first define and verify moderator/admin authorization server-side.

## Data boundary

Only a synthetic test payload is accepted. The gateway does not connect to social tables, fetch reports, read posts, process direct messages, store classifications, or change moderation status. The quota and usage records store task/provider/model, character count, outcome, latency and timestamp—not content or prompts. Model output is a classification signal only and always returns **human_review_required**.

## Deployment boundary

Do not deploy this function or apply its migration until the provider's current privacy/retention terms and account-specific free quota have been checked, required secrets have been configured securely, moderator authorization and provider fallback have been implemented, and synthetic tests have passed. Deployment and migration application must be separate approved steps.

## Next implementation gates

1. Complete CI verification of the current branch.
2. Review provider privacy controls and confirm Groq free-tier quotas from the account dashboard.
3. Review the private operational migration; apply it only after explicit approval.
4. Establish a trusted moderator authorization source and verify it server-side.
5. Add an approved second free provider and safe fallback behavior.
6. Extend the gateway from synthetic fixtures to reported public posts only, retaining human review.
