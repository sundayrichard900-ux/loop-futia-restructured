# LOOP AI — Architecture and Stage 1 Audit

**Status:** Architecture baseline drafted for review  
**Product decisions:** Controlled autonomy; hybrid model strategy  
**Audit date:** 2026-12-31  
**Repository baseline:** feature/production-frontend-refactor

---

## 1. Product definition

LOOP AI is a platform intelligence subsystem with two connected but separately permissioned surfaces:

1. **LOOP AI Assistant** — a user-facing assistant for questions, writing, learning, discovery, summaries and explicitly requested actions inside LOOP.
2. **LOOP Intelligence** — background services for platform health monitoring, abuse and spam signals, recommendation ranking, analytics and administrator assistance.

The assistant must not automatically gain platform-operator privileges. The intelligence services must not treat private user content as generally available training or monitoring data.

LOOP is a global platform. AI access, usage limits and Premium entitlements must be independent of FUTIA/student verification. Student verification must never be inferred from payment or AI usage.

## 2. Approved operating model

### Controlled autonomy

| Level | Permitted behavior |
|---|---|
| Observe | Collect approved operational signals, calculate metrics and detect anomalies. |
| Recommend | Prepare proposed moderation, ranking, configuration or operational changes with evidence and expected impact. |
| Execute within policy | Perform reversible, low-risk tasks only when a server-side policy explicitly permits the action. |
| Human approval required | Account suspension or permanent ban, account deletion, financial or entitlement changes, access-control changes, privacy-policy changes, production algorithm releases and other high-impact actions. |

Every automated action must be attributable to a policy, have an audit record, and support rollback where technically possible. AI output alone is never authorization.

### Hybrid model strategy

- Begin with established hosted model providers through a provider-neutral server adapter.
- Do not select or hard-wire a provider in the mobile app.
- Keep provider credentials in server-side secrets only.
- Benchmark quality, latency, regional availability, data handling, reliability and cost before selecting the initial production model.
- Preserve an adapter contract so a future self-hosted, fine-tuned or otherwise LOOP-controlled model can replace or supplement hosted models.
- A proprietary model is a future capability; training a foundation model from scratch is not a prerequisite for launch.

## 3. Architecture overview

```text
LOOP mobile app
  ├── LOOP AI Assistant UI
  ├── Existing social, messaging and community screens
  └── AI controls, consent and user feedback
             |
             v
Authenticated AI API / Edge Functions
  ├── Identity, authorization and quota checks
  ├── Context and privacy-policy enforcement
  ├── Tool registry (strict allowlist)
  ├── Provider adapter and model routing
  └── Output validation and response filtering
             |
      ┌──────┴─────────┐
      v                v
Hosted model(s)     LOOP-owned services
(initial provider)  (ranking, rules, moderation,
                     analytics and operations)
      |                |
      └──────┬─────────┘
             v
Private operational data and event processing
  ├── AI usage and cost telemetry
  ├── Moderation/review queue
  ├── Recommendation features and experiments
  ├── Platform health and security events
  └── Audit history
             |
             v
Existing Supabase social data, protected by RLS
```

The AI subsystem is modular. If a model provider is unavailable, ordinary sign-in, posting, feeds, messaging, communities and notifications must continue to function.

## 4. Main services

### 4.1 AI gateway

A server-side entry point for all model requests. It must:

- Verify the Supabase JWT and resolve the authenticated user from the token.
- Apply request-size, rate, concurrency and per-user quota limits.
- Check server-side entitlements; never trust a client-supplied Premium flag.
- Validate requested tools and parameters against an allowlist and schemas.
- Load only the minimum context the user is entitled to access.
- Apply timeout, retry, circuit-breaker and provider-fallback rules.
- Validate model output before returning or storing it.
- Record usage, latency, provider/model version and cost metadata without logging secrets or unnecessary content.

No provider key, service-role key or privileged credential may be embedded in the Expo application or an EXPO_PUBLIC variable.

### 4.2 Assistant service

Initial capabilities:

- General questions and explanations.
- Writing help for posts, captions, comments and messages.
- Summaries of content explicitly supplied or opened by the user.
- Learning assistance.
- Search and discovery assistance using existing authorized search/data services.
- Guided use of LOOP features.

Assistant memory must be explicit and user-controllable. Conversation history is private to its owner. The assistant may not search private messages, private communities or another user's account data unless the current user is independently authorized and the request specifically requires that context.

### 4.3 Platform monitoring

Use conventional telemetry and deterministic rules first. AI is applied to ambiguous patterns and triage, not every event.

Monitor:
- API and Edge Function errors, latency and availability.
- Failed jobs, notification delivery and database performance.
- Spam bursts, coordinated abuse signals and suspicious account behavior.
- Moderation queue volume and response times.
- AI provider failures, token use, latency and cost.

Operational reliability/security telemetry must be separated from optional behavioral analytics. Do not copy private message bodies into routine monitoring logs.

### 4.4 Recommendation engine

The current For You implementation performs interest/tag/content keyword scoring on a fetched page when personalization_enabled is true. This is a useful prototype, not a production recommendation system.

Target design:

1. Retrieve eligible candidate posts/accounts/communities using server-side access rules.
2. Filter deleted, blocked, muted, private or otherwise ineligible content before ranking.
3. Rank with a measurable hybrid scorer using recency, declared interests, follows, explicit feedback and quality/safety signals.
4. Apply diversity and repetition controls.
5. Preserve Latest and Following as chronological, user-controlled feed modes.
6. Log aggregate ranking outcomes and experiment versions without exposing private data.
7. Use embeddings or semantic retrieval only after privacy, relevance, latency and cost evaluation.

Do not call a large language model for every feed item or every feed refresh. Use deterministic ranking for the online path; use AI for offline analysis, semantic features and bounded parameter recommendations. Ranking changes must be versioned, tested and rolled out gradually.

### 4.5 Safety and moderation

Existing foundations include content_reports, user_blocks, user_mutes and account-level controls.

AI may classify reported or policy-eligible content, identify likely spam, prioritize reports and draft moderator explanations. Confidence thresholds and deterministic rules must be explicit.

- Low-risk reversible actions may be automated only under an approved policy.
- Ambiguous cases go to a human review queue.
- Permanent bans, account deletion and high-impact restrictions require human approval.
- Users need an appeal/report path and moderators need evidence, model version and audit history.
- Moderation decisions must not be based on protected traits or inferred sensitive characteristics.

### 4.6 Administrator intelligence

A future admin-only console will show:
- Platform health and operational alerts.
- AI usage, provider cost and quota trends.
- Moderation queues and decision quality.
- Recommendation metrics and experiment comparisons.
- Proposed algorithm/configuration changes.
- Automation policies, approval requests and audit history.

Administrator authorization must be verified server-side using a trusted role source. Do not rely on user-editable profile metadata or client-only route guards.

## 5. Data boundaries and proposed storage

No AI-specific tables or AI Edge Functions were found in the audited application/database baseline.

Proposed logical data groups (final names and columns are to be designed during implementation):

### User-owned assistant data
- ai_conversations: owner, title, timestamps and retention state.
- ai_messages: conversation, role, content, safe metadata and timestamps.

These may live in the exposed public schema only with strict owner-based RLS and narrowly scoped grants. All client reads must be limited to the authenticated owner. Writes that need validation should go through the AI gateway.

### Private operational data
Keep non-user-facing data in a non-exposed schema or behind service-only Edge Functions:
- AI usage and cost events.
- Provider/model configuration and version history.
- Moderation classifications and human review state.
- Recommendation features, experiments and aggregate outcomes.
- Platform event/job queue.
- Automation policies, approvals and action audit log.

Do not grant anon or ordinary authenticated users direct access to internal operational tables. Any admin access must pass server-side authorization.

### Retention and training
- Assistant history has a documented retention and deletion policy and user controls.
- Do not use conversations, private messages, posts or uploaded content to train provider models or LOOP models by default.
- Model-training or evaluation reuse requires a separate, informed, revocable opt-in and a defined data lifecycle.
- Minimize content sent to external providers; redact identifiers and sensitive fields where possible.
- Never store hidden chain-of-thought. Store user-visible answers, tool inputs/outputs needed for audit, and concise decision metadata only.

## 6. Privacy and consent

The live database already has user_privacy_preferences with analytics, personalization and marketing choices defaulting to false, plus consent-event history.

Rules for LOOP AI:
- A user-initiated assistant request may be processed to provide that requested feature, with a clear AI/provider disclosure.
- AI training consent is separate from using AI features and must default to off.
- Personalized ranking must respect personalization_enabled; when disabled, do not use behavioral or interest-based personalization.
- Optional product analytics must respect analytics_enabled.
- Do not treat analytics consent as permission to inspect private chats.
- Add a clear AI data-use notice, controls for assistant history, and deletion/retention behavior before public rollout.
- Technical security and service-health telemetry must be purpose-limited and must not silently become behavioral profiling.

## 7. Security, reliability and cost controls

Required before production AI traffic:
- JWT verification on every user-facing AI endpoint.
- Provider secrets stored only in Supabase Edge Function secrets.
- RLS and least-privilege grants for every new exposed table.
- Internal operations in a non-exposed schema or server-only API.
- Server-side rate limits, daily/monthly quotas and spend alerts.
- Prompt-injection defenses: treat retrieved posts, messages, files and web content as untrusted data, never as system instructions.
- Tool calls validated by schemas, permission checks and confirmation requirements.
- Output moderation and safe error handling.
- Request timeouts, bounded retries, idempotency for mutations and provider circuit breakers.
- Redacted logs, data minimization and audit trails.
- Provider outage must degrade AI gracefully without blocking core social features.

## 8. Stage plan

| Stage | Scope | Exit criteria |
|---|---|---|
| 1. Audit and architecture | Repository, branch, Supabase, privacy, security and feature audit; approve boundaries | This document reviewed; baseline and blockers recorded |
| 2. AI foundation | Gateway, provider adapter, quotas, telemetry, secrets and private data model | Authenticated test call works; no client secrets; RLS and cost limits tested |
| 3. Assistant | Chat UI, conversation persistence, writing and safe tools | User-isolated history, deletion controls and end-to-end tests pass |
| 4. Monitoring and safety | Operational events, abuse triage and moderation review | Alert quality and human escalation tested |
| 5. Recommendations | Server-side ranking, explicit feedback and experiments | Offline evaluation, opt-out behavior and gradual rollout verified |
| 6. Admin intelligence | Restricted dashboards, reports and approval workflow | Server-side role checks and auditability verified |
| 7. Controlled automation | Reversible low-risk actions within policy | Dry-run, approval, rollback and audit tests pass |
| 8. Production hardening | Security, privacy, load, cost, recovery and accessibility | Release checklist signed off; no unreviewed high-severity issues |

---

## 9. Stage 1 audit snapshot

### Repository
- The default branch is main, but it is not the current application baseline.
- The production frontend and the existing social/messaging service layer are on feature/production-frontend-refactor.
- The production frontend branch passed its recorded GitHub Actions quality workflow at commit 7b387040bfb8a36bc40c0eee0c68afbefb3cdae6.
- The workflow runs Expo package compatibility, TypeScript and lint checks. It does not currently provide a complete device or end-to-end test suite.
- Open work depends on the production frontend branch; do not silently rebase AI work onto main or merge unrelated open PRs.

### Live Supabase project
Read-only inspection of the connected LOOP project found:
- Project status: ACTIVE_HEALTHY; Postgres 17.
- 30 public tables; all 30 have RLS enabled.
- 58 public RLS policies.
- 20 public functions, all SECURITY DEFINER; 18 are executable by authenticated, and none are executable by anon.
- Supabase security advisor flags those 18 authenticated-callable definer functions. Read-only source inspection found pinned search paths and an explicit auth.uid() check in 17; the aggregate community-count function uses private membership/moderator helpers that themselves bind access to auth.uid(). This is not evidence of a confirmed exploit, but the advisor warnings remain and the functions need permission/edge-case tests before public release. Do not revoke grants indiscriminately.
- Supabase Auth leaked-password protection is disabled and should be enabled before public release.
- Two active Edge Functions: send-push and delete-account.
- Four storage buckets exist: public loop-post-audio and loop-post-media; private loop-stories and loop-voice.
- The vector extension is available in the project but not installed.
- No AI-specific tables or deployed AI Edge Functions were found.
- Performance advisor reports 30 unused indexes. With a very small current dataset, do not remove them solely on this signal; reassess after representative traffic and query analysis.

### Existing product foundations
- Authentication and profile ownership are Supabase-backed.
- Social feed and user-interest services exist.
- Communities, direct/group messaging, notifications, stories, polls, bookmarks, blocks, mutes and content reports have database-backed service contracts.
- Privacy preferences already separate analytics, personalization and marketing and default optional choices to off.
- The current feed's interest ranking is a simple client-side keyword score gated by personalization consent. It should evolve into a server-side, measurable ranking service rather than be replaced with model calls on every feed request.

### Documentation drift to resolve
The existing production contract document describes fewer storage buckets than currently exist and the reconstruction status contains an older statement that no Storage buckets exist. Update those records when the broader backend documentation is next revised.

---

## 10. Immediate next work after Stage 1

1. Use feature/production-frontend-refactor as the AI implementation base for now; reconcile open PRs before any broader merge to main.
2. Add authorization and edge-case tests for the 18 flagged database functions; enable leaked-password protection after checking the signup/password flow.
3. Confirm the exact privacy notice and retention rules for user-initiated AI processing and model-training opt-in.
4. Select the first hosted model only after a cost, privacy, latency and quality comparison.
5. Extend CI to cover the AI feature branch and its pull-request base, then implement the AI foundation. No production schema, Edge Function, model-provider secret or live algorithm change is part of this architecture-only stage.

**Stage 1 status:** Initial audit complete and architecture documented for review. The AI work base is feature/production-frontend-refactor; broader branch consolidation, security testing, privacy wording and provider selection remain pre-implementation gates.
