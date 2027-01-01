# LOOP AI Foundation — Implementation Notes

**Branch:** feature/loop-ai-foundation  
**Status:** Isolated implementation scaffold; synthetic tests only  
**Provider:** Groq adapter implemented for evaluation; not approved for production traffic

## What is included

- A provider-neutral classification contract with strict output validation.
- A Groq adapter behind the shared provider interface.
- A Cloudflare Workers AI adapter using the documented Llama 3.3 70B model and JSON-schema response mode; credentials are server-side environment variables only.
- A provider-routing primitive that supports ordered, explicitly configured fallback and reports which provider produced the classification.
- Automated routing tests proving fallback occurs only after transient provider unavailability/timeouts; quota, rate-limit, configuration and malformed-output errors fail closed.
- Request timeout, bounded input/output, structured JSON response handling and normalized provider errors.
- An internal Edge Function endpoint protected by a server-side token for synthetic tests only.
- A separate authenticated moderator-check endpoint that verifies the Supabase user session and checks a server-managed platform moderator registry.
- A server-managed platform moderator registry and append-only assignment/revocation audit migration. The sole existing LOOP account has an active, audited platform `admin` assignment.
- A private operational migration defining a disabled-by-default AI control record, daily/monthly quota buckets and minimal usage metadata.
- Server-side quota checks and usage-event finalization in the synthetic gateway, including the provider/model that actually completed the request.
- Deno tests for provider contracts and moderator authorization.
- CI checks for app type safety, lint, Edge Function type-checking and AI/moderator tests.

## Moderator authorization

The live LOOP database has community-level owner/moderator roles but no global platform moderator role. Community permissions are scoped to one community and cannot authorize platform-wide content review. User-editable profile labels are not authorization data.

The new `public.loop_moderators` registry is server-managed:
- Only the Supabase `service_role` can read or change registry rows.
- RLS is enabled; `anon`, `authenticated` and `PUBLIC` receive no table privileges.
- Allowed roles are `moderator` and `admin`.
- Every assignment or change requires a trusted `changed_by` user and a reason.
- An audit trigger records assignment, role update and revocation events.
- The registry is protected by RLS and service-role-only grants. The sole existing account was assigned the initial `admin` role through a guarded bootstrap migration that aborts unless exactly one Auth account exists.
- The moderator-check Edge Function validates the bearer token against Supabase Auth, then checks the active registry entry with a server-side secret client. It returns only the caller's own authorization result.

There is no client-side role assignment endpoint and no reliance on `user_metadata`, profile labels, or community membership for platform moderator access. The initial platform owner assignment is recorded in the audit table. Future moderator assignments must use a controlled server-side process. Do not place the Supabase secret/service-role key in the app.

## Deliberate limitations

This is not a production moderation system and must not receive real user content.

The AI gateway remains synthetic-only and is not deployed. It does not fetch reports or posts, process direct messages, store classifications, or change moderation status. The moderator-check endpoint only verifies the caller's access; it does not return reports or content.

The moderator-registry migration has been applied to the live Supabase project. The separate AI quota/control migration is committed but has not been applied. No provider key or internal AI token has been created or deployed. The sole existing LOOP account has an audited platform `admin` assignment in the live moderator registry; this does not by itself grant access to an undeployed review UI or deploy the moderator-check function.

The AI quota control includes a global kill switch, synthetic-only mode, approved-provider allowlist, global daily/monthly request ceilings, a task-level daily ceiling and metadata-only usage events. The counters are serialized through a locked control row to avoid concurrent requests exceeding configured limits.

Provider fallback routing is implemented as a tested, provider-neutral primitive and is now called by the synthetic gateway. The gateway currently supplies only Groq as an eligible provider, so no cross-provider fallback is active yet. Usage finalization records the provider and model that completed the classification and refuses to finalize against a provider outside the server-managed allowlist. The Cloudflare Workers AI adapter remains isolated and is not called by the gateway. This is deliberate: Cloudflare's published Workers Free allocation is 10,000 neurons/day, while LOOP's current quota accounting is request-based and does not yet enforce a verified neuron budget. Do not enable Cloudflare routing until provider-specific neuron accounting or a conservative, independently validated hard cap is implemented and account-level usage is verified. Cloudflare's published pricing says usage beyond the free allocation requires a Workers Paid plan; LOOP must stop rather than upgrade or incur charges. Published data-usage terms and model licensing still require account-specific/legal review before real content is sent. Groq's Trust Center says inputs and outputs may be retained for 30 days by default unless applicable zero-retention controls or an agreement changes that. These terms are a preliminary review, not approval for real LOOP content. A real-content pilot also requires a reviewed report-to-public-post lookup, moderator review queue, human decision workflow and abuse-resistant rate limiting.

## Data boundary

Only synthetic test payloads can reach the classification provider. The gateway does not connect to social tables, fetch reports, read posts, or process direct messages. The quota and usage records store task/provider/model, character count, provider-reported input/output token counts when available, the reserved token amount, confirmation status, outcome, latency and timestamp—not content or prompts. Before inference, the gateway reserves 16,384 tokens against provider-specific daily and monthly budgets. The initial Groq budget is 250,000 tokens/day and 5,000,000 tokens/month; these are conservative operational caps, not a price guarantee. When Groq reports actual usage, finalization replaces the reservation with the reported total and releases unused capacity. If usage metadata is absent, the full reservation remains charged. If actual usage exceeds the reservation, the overage is charged and subsequent requests are blocked once the budget is exhausted. Groq token counts are captured from its response usage metadata. These token totals are observability data, not yet a hard token or monetary spend ceiling; the existing server-side request ceilings remain the enforced limit. Model output is a classification signal only and always returns **human_review_required**.

## Deployment boundary

Do not deploy these functions or apply either migration until the provider's current privacy/retention terms and account-specific free quota have been checked, provider-specific quota enforcement is implemented for every enabled provider, the required secrets have been configured securely, the initial moderator assignment process has been reviewed, the public-post review queue is ready, and synthetic/database tests have passed. Cloudflare must remain disabled until its free-neuron budget can be enforced and independently verified. Deployment, secret configuration, moderator provisioning and migration application are separate approved steps.

## Next implementation gates

1. Complete CI verification of moderator authorization changes.
2. Review both SQL migrations and run Supabase security advisors against a disposable/staging database.
3. Confirm the platform owner account and preserve the audited initial admin assignment; any future moderator assignments must use a trusted server-side process.
4. Complete account-specific privacy/retention and model-terms review before considering any real public-post pilot; keep Cloudflare excluded until its free-neuron budget can be enforced and independently verified.
5. Implement and verify the reported-public-post lookup and human review queue; explicitly exclude private messages and community/private or follower-only posts.
6. Keep AI recommendations advisory; moderators make the final decision.


## Admin telemetry

The admin-only `loop-ai-admin-telemetry` Edge Function verifies the caller's current platform role and requires `admin`; moderator-only accounts are denied. It reads a bounded, metadata-only snapshot through a service-role-only RPC. The snapshot includes runtime flags, approved providers, request/token bucket totals, provider budget limits and at most 50 usage events from the previous 30 days. It excludes prompts, post text, reports, private messages, private community content and user identifiers. The mobile AI Operations screen is read-only and is linked from the moderation area only for platform admins. The RPC is not executable by `anon` or `authenticated` roles. The telemetry migration is part of PR #8 and must not be applied to production without the separate migration approval.
