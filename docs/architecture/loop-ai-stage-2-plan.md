# LOOP AI — Stage 2 Foundation Plan

**Status:** Design plan; no provider selected for production and no live services changed  
**Scope:** Internal platform intelligence only  
**Base branch:** feature/production-frontend-refactor  
**Architecture branch:** feature/loop-ai-architecture

## 1. Purpose and exclusions

Stage 2 establishes the secure server-side foundation for AI features embedded in LOOP's existing product and administration workflows.

Included:
- content/spam classification for policy-eligible content and reports;
- moderation triage and evidence summaries;
- operational anomaly triage;
- recommendation support and offline analysis;
- restricted administrator insights;
- provider-independent model routing, quotas and telemetry.

Explicitly excluded:
- a conversational user-facing LOOP AI Assistant;
- a standalone AI chat screen or AI conversation history;
- autonomous permanent bans, account deletion, financial changes, entitlement changes, or access-control changes;
- sending private direct-message bodies or private community conversations to a model for general monitoring;
- model training on user content by default.

## 2. Provider evaluation

### Initial shortlist

| Candidate | Role in evaluation | Strength | Constraint / risk |
|---|---|---|---|
| Groq API | First pilot candidate | OpenAI-compatible API and fast inference; provider documents that inference inputs/outputs are not retained by default, with limited reliability/abuse retention unless ZDR is enabled. | Free quotas are organization/model-specific and must be verified in the account dashboard. ZDR and data controls must be configured before any eligible content is sent. |
| Cloudflare Workers AI | Alternative provider | Open model catalog and 10,000 Neurons/day free allocation. | Neuron consumption varies by model/task; exceeding the daily free allocation requires Workers Paid. |
| OpenRouter free variants | Development/benchmark option | Unified API and model choice; can help compare multiple models behind one adapter. | Standard free-variant allowance is 20 RPM and 50 requests/day; underlying provider data handling also matters. Not the preferred sole production dependency. |

Google Gemini free-tier is not in the initial shortlist for user-content classification because Google's unpaid tier terms permit use of prompts/responses to improve products and human review. It may be reconsidered only for non-sensitive synthetic test data or after a suitable paid/privacy tier is approved.

### Provisional direction

- Benchmark Groq first using synthetic and public test fixtures only.
- Evaluate Cloudflare Workers AI as the second provider.
- Keep OpenRouter for model comparison and non-sensitive development tests.
- Do not enable production content processing until the provider's current terms, region/data location, retention settings, commercial-use rights, quotas and account-specific limits have been checked.
- No provider or model ID is hard-coded into the mobile app.

## 3. Provider-independent gateway

All model calls must pass through a server-side gateway, implemented as Supabase Edge Functions or another explicitly approved trusted backend.

Request flow:

1. Receive a trusted internal event or authenticated admin request.
2. Verify JWT and server-side role/permission where applicable.
3. Validate event type, payload schema, size and data classification.
4. Apply purpose-specific policy and minimize/redact content.
5. Check global, task, provider and tenant/user budgets.
6. Select an approved provider/model through a server-side adapter.
7. Send a constrained task prompt and require schema-valid structured output.
8. Validate output, confidence and allowed labels.
9. Apply deterministic policy thresholds.
10. Store a minimal decision record and enqueue human review when required.
11. Emit usage, latency, failure and quota telemetry without storing unnecessary content.

### Adapter contract

Each provider adapter must implement:
- provider/model identity and supported task types;
- structured request serialization;
- normalized response parsing;
- timeout and cancellation;
- error classification (quota, rate limit, unavailable, invalid request, policy rejection);
- usage/latency metadata extraction;
- provider health status.

Provider-specific SDKs must remain behind this interface. Provider keys live only in server-side secrets, never in Expo variables, source code, client bundles or logs.

## 4. Quota and fallback policy

Proposed safeguards:
- Hard daily and monthly global ceilings.
- Separate budgets for moderation, operational analysis and recommendation experiments.
- Per-event deduplication and idempotency.
- Queue priorities so safety triage is not starved by low-priority analytics.
- Maximum input/output sizes and strict timeouts.
- Circuit breakers and exponential backoff for transient failures.
- No retry loops on quota-exhaustion responses.
- A kill switch for all model traffic and separate switches per task/provider.
- Alerts before a budget is exhausted.

**Recommended fallback:** On provider outage or provider-specific rate limiting, route only to a second provider that has passed the same privacy, task-quality and commercial-use checks. On exhaustion of the platform's own global free quota, pause non-critical AI jobs and keep deterministic rules/manual review operating. Do not silently switch to a paid route. If no approved free provider is available, fail closed for AI enrichment while LOOP's core product continues to work.

## 5. Data policy

Allowed inputs must be purpose-limited:
- public posts and public profile fields where platform policy permits;
- content explicitly submitted through a report/moderation workflow;
- account/security metadata needed for abuse detection, minimized and pseudonymized;
- aggregate operational metrics and system events;
- user-declared interests and permitted engagement signals for personalization, only when personalization consent is enabled.

Not allowed for general AI monitoring:
- private direct-message bodies;
- private group/community message bodies;
- private media or files unrelated to a user report or explicitly authorized workflow;
- sensitive attributes or inferred protected traits;
- raw credentials, access tokens, payment details or authentication secrets.

Never use content to train provider or LOOP models by default. Any future training/evaluation reuse needs separate informed, revocable opt-in and a documented lifecycle.

## 6. Output contract and human control

Model output must be machine-readable and limited to declared fields, for example:
- task and policy version;
- classification labels from an allowlist;
- confidence score with calibrated meaning;
- concise evidence references (not hidden reasoning);
- recommended next step;
- model/provider/version and timestamp.

Model output is a signal, not authorization.

- Low-confidence or ambiguous classifications go to human review.
- AI may prioritize and summarize reports, not decide appeals.
- Reversible low-risk automation is permitted only under an explicit server-side policy, with audit and rollback.
- Account suspension, permanent bans, account deletion, financial/entitlement changes and access-control changes require human approval.

## 7. Proposed private operational records

Final schema names and grants require a separate migration review. Keep operational records in a non-exposed schema or behind service-only functions.

Logical records:
- `ai_provider_config`: approved provider/model IDs, enabled tasks, policy version and kill-switch state (secrets remain in secret manager).
- `ai_usage_events`: task, provider/model, token/compute usage, latency, outcome, quota bucket and timestamp.
- `ai_task_queue`: event reference, task type, priority, idempotency key, status and retry metadata.
- `ai_classifications`: target reference, allowed labels, confidence, evidence references, model/policy versions and review state.
- `ai_review_actions`: human reviewer, action, reason and timestamp.
- `ai_automation_policies`: permitted reversible actions, thresholds, limits and approval requirements.
- `ai_action_audit`: policy, actor (human/service), action, before/after references and rollback state.

Do not store full prompts or copies of content unless a specific, documented moderation/legal workflow requires it. Retain only the minimum evidence required for a fair review and appeal.

## 8. Implementation sequence

1. Verify provider accounts, terms, privacy controls and actual free quotas.
2. Add server-side gateway and provider adapter with synthetic fixtures only.
3. Add quota accounting, circuit breakers, kill switches and redacted telemetry.
4. Add structured-output validation and deterministic policy thresholds.
5. Add a single narrow pilot: reported-public-content spam classification into a human review queue.
6. Evaluate false positives/negatives and reviewer workload before expanding to other task types.
7. Add operational anomaly triage and recommendation support only after the first pilot meets quality gates.

## 9. Exit criteria

Stage 2 foundation is ready for a limited pilot only when:
- no provider secret exists in the mobile app or repository;
- every request is authenticated or originates from a trusted server event;
- task/data allowlists and RLS/service permissions are tested;
- provider retention controls and terms are verified;
- global/task quotas and a kill switch are tested;
- quota exhaustion never triggers paid usage;
- provider failure does not block core LOOP functionality;
- structured outputs are validated and logged minimally;
- human review, audit and rollback paths are tested;
- CI covers type checks, lint, unit tests and security-sensitive gateway tests.

## 10. Open decisions

- Confirm whether provider failover between approved free providers is accepted. Recommended: yes for provider outage/rate limiting, but pause AI enrichment when all free quotas are exhausted.
- Confirm the exact first moderation policy labels and thresholds with the product/admin policy before implementation.
- Confirm data retention durations for classification records and review evidence.

No live Supabase schema, Edge Function, provider key, user data or production configuration has been changed by this plan.
