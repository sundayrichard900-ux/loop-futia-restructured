-- Community moderators can review reports for content in their own community.
revoke update,delete on public.content_reports from public,anon,authenticated;

alter table public.content_reports
  add column if not exists reviewed_by uuid references public.profiles(id) on delete set null,
  add column if not exists reviewed_at timestamptz,
  add column if not exists review_note text not null default ''
    check (char_length(review_note) <= 1000);

create table if not exists public.community_moderation_actions (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  report_id uuid not null references public.content_reports(id) on delete cascade,
  actor_id uuid not null references public.profiles(id) on delete cascade,
  action text not null check (action in ('reviewing','resolved','dismissed')),
  note text not null default '' check (char_length(note) <= 1000),
  created_at timestamptz not null default now()
);
create index if not exists community_moderation_actions_community_created_idx
on public.community_moderation_actions(community_id,created_at desc);

alter table public.community_moderation_actions enable row level security;

create policy "Community moderators read their moderation audit"
on public.community_moderation_actions
for select to authenticated
using (private.is_community_moderator(community_id));

create policy "Community moderators read reports for their community"
on public.content_reports
for select to authenticated
using (
  (
    target_type='post'
    and exists (
      select 1 from public.posts p
      where p.id=content_reports.target_id
        and p.community_id is not null
        and private.is_community_moderator(p.community_id)
    )
  )
  or (
    target_type='comment'
    and exists (
      select 1 from public.comments c
      join public.posts p on p.id=c.post_id
      where c.id=content_reports.target_id
        and p.community_id is not null
        and private.is_community_moderator(p.community_id)
    )
  )
);

revoke all on public.community_moderation_actions from public,anon,authenticated;
grant select on public.community_moderation_actions to authenticated;

create or replace function public.get_community_report_queue(
  p_community_id uuid,
  p_limit integer default 30,
  p_before timestamptz default null
)
returns table (
  report_id uuid,
  target_type text,
  target_id uuid,
  reason text,
  details text,
  report_status text,
  created_at timestamptz,
  content_preview text
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare
  v_limit integer := least(greatest(coalesce(p_limit,30),1),50);
begin
  if not private.is_community_moderator(p_community_id) then
    raise exception 'Community moderator access required';
  end if;

  return query
  select
    cr.id,
    cr.target_type,
    cr.target_id,
    cr.reason,
    cr.details,
    cr.status,
    cr.created_at,
    case
      when cr.target_type='post' then left(coalesce(p.content,''),500)
      else left(coalesce(c.content,''),500)
    end
  from public.content_reports cr
  left join public.posts p
    on cr.target_type='post' and p.id=cr.target_id
  left join public.comments c
    on cr.target_type='comment' and c.id=cr.target_id
  left join public.posts cp on cp.id=c.post_id
  where cr.target_type in ('post','comment')
    and coalesce(p.community_id,cp.community_id)=p_community_id
    and cr.status in ('open','reviewing')
    and (p_before is null or cr.created_at<p_before)
  order by cr.created_at desc, cr.id desc
  limit v_limit;
end;
$function$;

create or replace function public.review_community_content_report(
  p_community_id uuid,
  p_report_id uuid,
  p_decision text,
  p_note text default ''
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare
  v_user uuid := auth.uid();
  v_community_id uuid;
  v_status text;
  v_note text := left(btrim(coalesce(p_note,'')),1000);
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_decision is null or p_decision not in ('reviewing','resolved','dismissed') then
    raise exception 'Invalid moderation decision';
  end if;
  if not private.is_community_moderator(p_community_id) then
    raise exception 'Community moderator access required';
  end if;

  select coalesce(p.community_id,cp.community_id),cr.status
  into v_community_id,v_status
  from public.content_reports cr
  left join public.posts p
    on cr.target_type='post' and p.id=cr.target_id
  left join public.comments c
    on cr.target_type='comment' and c.id=cr.target_id
  left join public.posts cp on cp.id=c.post_id
  where cr.id=p_report_id
    and cr.target_type in ('post','comment')
  for update of cr;

  if not found or v_community_id is distinct from p_community_id then
    raise exception 'Report not found in this community';
  end if;
  if v_status in ('resolved','dismissed') then
    raise exception 'This report has already been closed';
  end if;

  update public.content_reports
  set status=p_decision,
      reviewed_by=v_user,
      reviewed_at=now(),
      review_note=v_note
  where id=p_report_id;

  insert into public.community_moderation_actions(
    community_id,report_id,actor_id,action,note
  ) values (
    p_community_id,p_report_id,v_user,p_decision,v_note
  );

  return p_decision;
end;
$function$;

revoke all on function public.get_community_report_queue(uuid,integer,timestamptz) from public,anon;
revoke all on function public.review_community_content_report(uuid,uuid,text,text) from public,anon;
grant execute on function public.get_community_report_queue(uuid,integer,timestamptz) to authenticated;
grant execute on function public.review_community_content_report(uuid,uuid,text,text) to authenticated;
