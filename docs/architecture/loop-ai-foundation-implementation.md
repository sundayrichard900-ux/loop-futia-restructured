# LOOP AI Foundation — Implementation Notes

**Branch:** \`feature/loop-ai-foundation\`  
**Status:** Isolated implementation scaffold; synthetic tests only  
**Provider:** Groq adapter implemented for evaluation; not approved for production traffic

## What is included

- A provider-neutral classification contract with strict label and output validation.
- A Groq adapter behind the shared provider interface.
- Request timeout, bounded input/output, structured JSON response handling and normalized provider errors.
- An internal Edge Function endpoint protected by a server-side internal token.
- A synthetic-only gate. The endpoint refuses all non-synthetic sources.
- Deno tests using mocked provider responses.
- CI checks for Edge Function type safety and contract tests.

## Deliberate limitations

This is not a production moderation system and must not receive real user content.

The endpoint requires all of the following server-side environment variables before it can run:
- \`LOOP_AI_ENABLED=true\`
- \`LOOP_AI_SYNTHETIC_TESTS_ONLY=true\`
- \`LOOP_AI_INTERNAL_TOKEN\`
- \`LOOP_AI_GROQ_API_KEY\`
- \`LOOP_AI_GROQ_MODEL\`

No values are committed. No provider key or internal token has been created, requested, or deployed. The endpoint is not deployed to Supabase.

The current scaffold does not yet implement persistent global quota accounting, daily/monthly budgets, provider fallback, a kill-switch control plane, usage storage, a moderation queue, or moderator authorization. These are required before production use. In particular, the current \`content_reports\` policies allow users to submit and read their own reports; they do not establish a trusted moderator role. A production workflow must first define and verify moderator/admin authorization server-side.

## Data boundary

Only a synthetic test payload is accepted. The gateway does not connect to the database, fetch reports, read posts, process direct messages, store classifications, or change moderation status. Model output is a classification signal only and always returns \`human_review_required\`.

## Deployment boundary

Do not deploy this function until the provider's current privacy/retention terms and account-specific free quota have been checked, the required secrets have been configured securely, persistent quota enforcement and moderator authorization have been implemented, and synthetic tests have passed. Deployment must be a separate approved step.

## Next implementation gates

1. Run Deno type-checks and tests in CI.
2. Review provider privacy controls and confirm Groq free-tier quotas from the account dashboard.
3. Design a private operational schema and atomic quota controls; review the migration before applying it.
4. Establish a trusted moderator authorization source and verify it server-side.
5. Extend the gateway from synthetic fixtures to reported public posts only, retaining human review.
