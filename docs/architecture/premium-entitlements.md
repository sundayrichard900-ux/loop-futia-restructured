# LOOP Premium entitlement foundation

## Product boundary
LOOP is a global platform. Premium is an account-level entitlement available independently of FUTIA student verification. Paying for Premium must never grant student verification, FUTIA-only community access, moderator status, or any other trust/safety permission.

## Current implementation
- `user_entitlements` stores the account plan, lifecycle status, explicit feature keys and optional expiry.
- The table has RLS enabled and no direct client grants.
- Only the Supabase `service_role` can write entitlement records.
- Authenticated clients use `get_my_entitlements()`, which returns only the caller's normalized entitlement snapshot.
- Expired, revoked, inactive and otherwise non-active records resolve to the free plan with no feature keys.
- The client helper `hasEntitlement` fails closed unless the plan is Premium, status is active, the record has not expired and the feature key is present.

## Deliberately not included
- No payment processor, checkout, billing portal or webhook.
- No client-side Premium purchase or entitlement mutation.
- No pricing, feature paywall or subscription promises.
- No provider customer IDs or payment credentials.
- No link between Premium and student verification.

## Required before paid launch
1. Choose and review the payment provider and supported countries/currencies.
2. Implement authenticated, signature-verified server webhooks with idempotency.
3. Define refunds, chargebacks, cancellations, grace periods and renewal failure handling.
4. Add an append-only entitlement event/audit trail and reconciliation job.
5. Complete privacy, consumer-protection, tax and legal review for launch markets.
6. Add tests for replayed, out-of-order and forged webhook events.
7. Confirm that essential social functions remain available on the free plan.

No production migration has been applied and no payment integration is active.
