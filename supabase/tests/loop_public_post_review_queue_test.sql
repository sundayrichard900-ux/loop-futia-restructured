-- Integration tests for the public-global-post human review queue.
-- Run by .github/workflows/moderation-database.yml against an ephemeral PostgreSQL 17 database.
-- All fixtures are created inside this transaction and rolled back.

begin;
select plan(18);

insert into auth.users (
  id, aud, role, email, email_confirmed_at, raw_user_meta_data, created_at, updated_at
) values
(
  '10000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
  'loop-review-mod@test.invalid', now(),
  '{"username":"review_mod_test","display_name":"Review Moderator","minimum_age_confirmed":true,"minimum_age_policy_version":"test-v1","terms_accepted":true,"terms_version":"test-v1","privacy_notice_acknowledged":true,"privacy_version":"test-v1"}'::jsonb,
  now(), now()
),
(
  '10000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated',
  'loop-review-reporter@test.invalid', now(),
  '{"username":"review_reporter_test","display_name":"Review Reporter","minimum_age_confirmed":true,"minimum_age_policy_version":"test-v1","terms_accepted":true,"terms_version":"test-v1","privacy_notice_acknowledged":true,"privacy_version":"test-v1"}'::jsonb,
  now(), now()
),
(
  '10000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated',
  'loop-review-owner@test.invalid', now(),
  '{"username":"review_owner_test","display_name":"Review Owner","minimum_age_confirmed":true,"minimum_age_policy_version":"test-v1","terms_accepted":true,"terms_version":"test-v1","privacy_notice_acknowledged":true,"privacy_version":"test-v1"}'::jsonb,
  now(), now()
),
(
  '10000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated',
  'loop-review-nonmod@test.invalid', now(),
  '{"username":"review_nonmod_test","display_name":"Review Non Moderator","minimum_age_confirmed":true,"minimum_age_policy_version":"test-v1","terms_accepted":true,"terms_version":"test-v1","privacy_notice_acknowledged":true,"privacy_version":"test-v1"}'::jsonb,
  now(), now()
);

insert into public.loop_moderators (user_id, role, active, changed_by, change_reason)
values (
  '10000000-0000-4000-8000-000000000001',
  'admin',
  true,
  '10000000-0000-4000-8000-000000000001',
  'Temporary pgTAP integration fixture'
);

insert into public.communities (id, slug, name, created_by, privacy)
values (
  '20000000-0000-4000-8000-000000000001',
  'review-queue-test-community',
  'Review Queue Test Community',
  '10000000-0000-4000-8000-000000000003',
  'private'
);

insert into public.posts (id, user_id, content, tag, audience, community_id)
values
(
  '30000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000003',
  'Public global post fixture', 'General', 'everyone', null
),
(
  '30000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000003',
  'Follower-only post fixture', 'General', 'followers', null
),
(
  '30000000-0000-4000-8000-000000000003',
  '10000000-0000-4000-8000-000000000003',
  'Private community post fixture', 'General', 'community',
  '20000000-0000-4000-8000-000000000001'
),
(
  '30000000-0000-4000-8000-000000000004',
  '10000000-0000-4000-8000-000000000003',
  'Community-scoped post with broad audience fixture', 'General', 'everyone',
  '20000000-0000-4000-8000-000000000001'
),
(
  '30000000-0000-4000-8000-000000000005',
  '10000000-0000-4000-8000-000000000003',
  'Second public global post fixture', 'General', 'everyone', null
);

insert into public.content_reports (id, reporter_id, target_type, target_id, reason, details, status, created_at)
values
(
  '40000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000002',
  'post', '30000000-0000-4000-8000-000000000001',
  'spam', 'Public global post report fixture', 'open', '2026-12-31T10:00:00Z'
),
(
  '40000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000002',
  'post', '30000000-0000-4000-8000-000000000002',
  'spam', 'Follower-only post report fixture', 'open', '2026-12-31T10:01:00Z'
),
(
  '40000000-0000-4000-8000-000000000003',
  '10000000-0000-4000-8000-000000000002',
  'post', '30000000-0000-4000-8000-000000000003',
  'spam', 'Private community post report fixture', 'open', '2026-12-31T10:02:00Z'
),
(
  '40000000-0000-4000-8000-000000000004',
  '10000000-0000-4000-8000-000000000002',
  'post', '30000000-0000-4000-8000-000000000004',
  'spam', 'Community-scoped post report fixture', 'open', '2026-12-31T10:03:00Z'
),
(
  '40000000-0000-4000-8000-000000000005',
  '10000000-0000-4000-8000-000000000002',
  'message', '50000000-0000-4000-8000-000000000001',
  'spam', 'Private message report fixture', 'open', '2026-12-31T10:04:00Z'
),
(
  '40000000-0000-4000-8000-000000000006',
  '10000000-0000-4000-8000-000000000002',
  'post', '30000000-0000-4000-8000-000000000005',
  'spam', 'Second public global post report fixture', 'open', '2026-12-31T10:05:00Z'
);

select ok(
  not has_function_privilege('anon', 'public.list_loop_public_post_reports(integer,timestamptz,uuid)', 'EXECUTE'),
  'anon cannot execute the review queue RPC'
);
select ok(
  not has_function_privilege('authenticated', 'public.list_loop_public_post_reports(integer,timestamptz,uuid)', 'EXECUTE'),
  'authenticated cannot execute the review queue RPC'
);
select ok(
  has_function_privilege('service_role', 'public.list_loop_public_post_reports(integer,timestamptz,uuid)', 'EXECUTE'),
  'service_role can execute the review queue RPC'
);
select ok(
  not has_function_privilege('anon', 'public.record_loop_public_post_report_decision(uuid,uuid,text,text)', 'EXECUTE'),
  'anon cannot execute the decision RPC'
);
select ok(
  not has_function_privilege('authenticated', 'public.record_loop_public_post_report_decision(uuid,uuid,text,text)', 'EXECUTE'),
  'authenticated cannot execute the decision RPC'
);
select ok(
  position('reporter_id' in pg_get_function_result('public.list_loop_public_post_reports(integer,timestamptz,uuid)'::regprocedure)) = 0,
  'queue result contract does not expose reporter identity'
);

set local role service_role;

select results_eq(
  $$select report_id from public.list_loop_public_post_reports(50, null, null) order by reported_at, report_id$$,
  $$values
    ('40000000-0000-4000-8000-000000000001'::uuid),
    ('40000000-0000-4000-8000-000000000006'::uuid)
  $$,
  'queue returns only reports for public global posts and excludes follower, community, and message reports'
);

select is(
  (select count(*)::integer from public.list_loop_public_post_reports(1, null, null)),
  1,
  'queue page size is bounded and returns the requested limit'
);

select is(
  public.record_loop_public_post_report_decision(
    '40000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000004',
    'resolved',
    'Unauthorized user must not decide'
  ),
  false,
  'non-moderator cannot record a decision'
);

select is(
  public.record_loop_public_post_report_decision(
    '40000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    'resolved',
    'Reviewed; policy violation confirmed.'
  ),
  true,
  'active platform admin can resolve an eligible public-post report'
);

select is(
  (select status from public.content_reports where id = '40000000-0000-4000-8000-000000000001'),
  'resolved',
  'successful decision updates report status'
);

select is(
  (select count(*)::integer from private.loop_moderation_decision_audit where report_id = '40000000-0000-4000-8000-000000000001'),
  1,
  'successful decision writes exactly one audit row'
);
select is(
  (select actor_user_id from private.loop_moderation_decision_audit where report_id = '40000000-0000-4000-8000-000000000001'),
  '10000000-0000-4000-8000-000000000001'::uuid,
  'audit row records the authenticated platform moderator'
);
select is(
  (select rationale from private.loop_moderation_decision_audit where report_id = '40000000-0000-4000-8000-000000000001'),
  'Reviewed; policy violation confirmed.',
  'audit row preserves the moderator rationale'
);

select is(
  public.record_loop_public_post_report_decision(
    '40000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    'dismissed',
    'Duplicate decision must be rejected.'
  ),
  false,
  'a closed report cannot receive a second decision'
);

select is(
  public.record_loop_public_post_report_decision(
    '40000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000001',
    'resolved',
    'Follower-only content must remain outside review.'
  ),
  false,
  'decision RPC rejects follower-only posts even when given a report ID'
);

update public.loop_moderators set active = false
where user_id = '10000000-0000-4000-8000-000000000001';

select is(
  public.record_loop_public_post_report_decision(
    '40000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000001',
    'resolved',
    'Revoked moderator must not decide.'
  ),
  false,
  'revoked moderator cannot record a decision'
);

select is(
  (select status from public.content_reports where id = '40000000-0000-4000-8000-000000000003'),
  'open',
  'rejected decision leaves report unchanged'
);

select * from finish();
rollback;
