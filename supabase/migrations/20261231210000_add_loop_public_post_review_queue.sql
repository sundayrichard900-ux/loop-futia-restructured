-- Server-side human review queue for reports of public, global posts only.
-- No content is sent to an AI provider by this migration or its endpoints.

create schema if not exists private;
grant usage on schema private to service_role;

create table private.loop_moderation_decision_audit (
  id bigint generated always as identity primary key,
  report_id uuid not null unique,
  post_id uuid not null,
  actor_user_id uuid not null references auth.users(id),
  previous_status text not null check (previous_status in ('open', 'reviewing')),
  decision text not null check (decision in ('resolved', 'dismissed')),
  rationale text not null check (char_length(rationale) between 8 and 500),
  created_at timestamptz not null default now()
);

alter table private.loop_moderation_decision_audit enable row level security;
revoke all on private.loop_moderation_decision_audit from public, anon, authenticated;
grant select, insert on private.loop_moderation_decision_audit to service_role;
grant usage, select on sequence private.loop_moderation_decision_audit_id_seq to service_role;

create or replace function public.list_loop_public_post_reports(
  p_limit integer default 30,
  p_before_created_at timestamptz default null,
  p_before_id uuid default null
)
returns table (
  report_id uuid,
  report_status text,
  report_reason text,
  report_details text,
  reported_at timestamptz,
  post_id uuid,
  post_text text,
  post_tag text,
  post_created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_limit is null or p_limit not between 1 and 50 then
    raise exception 'Invalid page size';
  end if;
  if (p_before_created_at is null) <> (p_before_id is null) then
    raise exception 'Both cursor fields must be supplied together';
  end if;

  return query
  select r.id, r.status, r.reason, r.details, r.created_at,
         p.id, p.content, p.tag, p.created_at
  from public.content_reports r
  join public.posts p on p.id = r.target_id
  where r.target_type = 'post'
    and r.status in ('open', 'reviewing')
    and p.audience = 'everyone'
    and p.community_id is null
    and (
      p_before_created_at is null
      or (r.created_at, r.id) < (p_before_created_at, p_before_id)
    )
  order by r.created_at desc, r.id desc
  limit p_limit;
end;
$$;

create or replace function public.record_loop_public_post_report_decision(
  p_report_id uuid,
  p_actor_user_id uuid,
  p_decision text,
  p_rationale text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_previous_status text;
  v_post_id uuid;
begin
  if p_report_id is null
     or p_actor_user_id is null
     or p_decision not in ('resolved', 'dismissed')
     or p_rationale is null
     or pg_catalog.char_length(pg_catalog.btrim(p_rationale)) not between 8 and 500 then
    return false;
  end if;

  -- Hold a row-level share lock so a concurrent moderator revocation waits
  -- until this decision transaction commits or rolls back.
  perform 1
  from public.loop_moderators m
  where m.user_id = p_actor_user_id
    and m.active = true
    and m.role in ('moderator', 'admin')
  for share;

  if not found then
    return false;
  end if;

  select r.status, p.id
  into v_previous_status, v_post_id
  from public.content_reports r
  join public.posts p on p.id = r.target_id
  where r.id = p_report_id
    and r.target_type = 'post'
    and r.status in ('open', 'reviewing')
    and p.audience = 'everyone'
    and p.community_id is null
  for update of r, p;

  if not found then
    return false;
  end if;

  update public.content_reports
  set status = p_decision
  where id = p_report_id
    and status = v_previous_status;

  if not found then
    return false;
  end if;

  insert into private.loop_moderation_decision_audit
    (report_id, post_id, actor_user_id, previous_status, decision, rationale)
  values
    (p_report_id, v_post_id, p_actor_user_id, v_previous_status, p_decision,
     pg_catalog.btrim(p_rationale));

  return true;
end;
$$;

revoke all on function public.list_loop_public_post_reports(integer, timestamptz, uuid)
  from public, anon, authenticated;
revoke all on function public.record_loop_public_post_report_decision(uuid, uuid, text, text)
  from public, anon, authenticated;

grant execute on function public.list_loop_public_post_reports(integer, timestamptz, uuid)
  to service_role;
grant execute on function public.record_loop_public_post_report_decision(uuid, uuid, text, text)
  to service_role;
