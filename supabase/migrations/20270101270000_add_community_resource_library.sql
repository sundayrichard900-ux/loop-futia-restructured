-- Community resource links are member-submitted and moderator-reviewed.
create table public.community_resources (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 100),
  description text not null default '' check (char_length(description)<=1000),
  url text not null check (char_length(url) between 8 and 1000),
  category text not null default 'General' check (char_length(category)<=40),
  status text not null default 'pending' check (status in ('pending','approved','rejected','removed')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index community_resources_visible_idx
  on public.community_resources(community_id,status,created_at desc);
create index community_resources_author_idx
  on public.community_resources(created_by,status,created_at desc);

alter table public.community_resources enable row level security;
revoke all on public.community_resources from public,anon,authenticated;

create or replace function public.get_community_resources(p_community_id uuid)
returns table (
  resource_id uuid,
  title text,
  description text,
  url text,
  category text,
  resource_status text,
  created_at timestamptz,
  reviewed_at timestamptz
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, auth, private
as $function$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not exists (
    select 1 from public.communities c
    where c.id=p_community_id
      and (c.privacy='open' or private.is_community_member(c.id) or private.is_community_moderator(c.id))
  ) then raise exception 'Community access required'; end if;

  return query
  select r.id,r.title,r.description,r.url,r.category,r.status,r.created_at,r.reviewed_at
  from public.community_resources r
  where r.community_id=p_community_id
    and (
      r.status='approved'
      or private.is_community_moderator(p_community_id)
      or (r.created_by=(select auth.uid()) and r.status in ('pending','rejected'))
    )
  order by case when r.status='pending' then 0 when r.status='approved' then 1 else 2 end,
    r.created_at desc;
end;
$function$;

create or replace function public.submit_community_resource(
  p_community_id uuid,
  p_title text,
  p_description text,
  p_url text,
  p_category text default 'General'
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare v_id uuid; v_url text := btrim(coalesce(p_url,''));
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not private.is_community_member(p_community_id) then
    raise exception 'Join this community before suggesting resources';
  end if;
  if char_length(btrim(coalesce(p_title,''))) not between 3 and 100 then
    raise exception 'Resource title must be 3–100 characters';
  end if;
  if char_length(coalesce(p_description,''))>1000 then raise exception 'Resource description is too long'; end if;
  if char_length(v_url) not between 8 and 1000 or v_url !~ '^https?://[A-Za-z0-9.-]+(:[0-9]{1,5})?(/[^[:space:]]*)?
    raise exception 'Resource link must be a valid HTTP or HTTPS URL';
  end if;
  if char_length(btrim(coalesce(p_category,'')))>40 then raise exception 'Resource category is too long'; end if;

  insert into public.community_resources(community_id,created_by,title,description,url,category)
  values(p_community_id,auth.uid(),btrim(p_title),coalesce(p_description,''),v_url,
    coalesce(nullif(btrim(p_category),''),'General'))
  returning id into v_id;
  return v_id;
end;
$function$;

create or replace function public.review_community_resource(
  p_resource_id uuid,
  p_decision text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare v_community_id uuid; v_status text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_decision is null or p_decision not in ('approved','rejected','removed') then raise exception 'Invalid resource decision'; end if;
  select community_id,status into v_community_id,v_status
  from public.community_resources where id=p_resource_id for update;
  if v_community_id is null then raise exception 'Resource not found'; end if;
  if not private.is_community_moderator(v_community_id) then
    raise exception 'Community moderator permission required';
  end if;
  if p_decision in ('approved','rejected') and v_status<>'pending' then
    raise exception 'Only pending resources can be reviewed';
  end if;
  if p_decision='removed' and v_status<>'approved' then
    raise exception 'Only approved resources can be removed';
  end if;
  update public.community_resources
  set status=p_decision,reviewed_by=auth.uid(),reviewed_at=now(),updated_at=now()
  where id=p_resource_id;
end;
$function$;

create or replace function public.delete_community_resource(p_resource_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare v_community_id uuid; v_author uuid; v_status text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select community_id,created_by,status into v_community_id,v_author,v_status
  from public.community_resources where id=p_resource_id for update;
  if v_community_id is null then raise exception 'Resource not found'; end if;
  if v_author<>(select auth.uid()) and not private.is_community_moderator(v_community_id) then
    raise exception 'Resource owner or moderator permission required';
  end if;
  if v_status not in ('pending','rejected') and not private.is_community_moderator(v_community_id) then
    raise exception 'Only moderators can delete published resources';
  end if;
  delete from public.community_resources where id=p_resource_id;
end;
$function$;

revoke all on function public.get_community_resources(uuid) from public,anon;
revoke all on function public.submit_community_resource(uuid,text,text,text,text) from public,anon;
revoke all on function public.review_community_resource(uuid,text) from public,anon;
revoke all on function public.delete_community_resource(uuid) from public,anon;
grant execute on function public.get_community_resources(uuid) to authenticated;
grant execute on function public.submit_community_resource(uuid,text,text,text,text) to authenticated;
grant execute on function public.review_community_resource(uuid,text) to authenticated;
grant execute on function public.delete_community_resource(uuid) to authenticated;
 then
    raise exception 'Resource link must be a valid HTTP or HTTPS URL';
  end if;
  if char_length(btrim(coalesce(p_category,'')))>40 then raise exception 'Resource category is too long'; end if;

  insert into public.community_resources(community_id,created_by,title,description,url,category)
  values(p_community_id,auth.uid(),btrim(p_title),coalesce(p_description,''),v_url,
    coalesce(nullif(btrim(p_category),''),'General'))
  returning id into v_id;
  return v_id;
end;
$function$;

create or replace function public.review_community_resource(
  p_resource_id uuid,
  p_decision text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare v_community_id uuid; v_status text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_decision is null or p_decision not in ('approved','rejected','removed') then raise exception 'Invalid resource decision'; end if;
  select community_id,status into v_community_id,v_status
  from public.community_resources where id=p_resource_id for update;
  if v_community_id is null then raise exception 'Resource not found'; end if;
  if not private.is_community_moderator(v_community_id) then
    raise exception 'Community moderator permission required';
  end if;
  if p_decision in ('approved','rejected') and v_status<>'pending' then
    raise exception 'Only pending resources can be reviewed';
  end if;
  if p_decision='removed' and v_status<>'approved' then
    raise exception 'Only approved resources can be removed';
  end if;
  update public.community_resources
  set status=p_decision,reviewed_by=auth.uid(),reviewed_at=now(),updated_at=now()
  where id=p_resource_id;
end;
$function$;

create or replace function public.delete_community_resource(p_resource_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare v_community_id uuid; v_author uuid; v_status text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select community_id,created_by,status into v_community_id,v_author,v_status
  from public.community_resources where id=p_resource_id for update;
  if v_community_id is null then raise exception 'Resource not found'; end if;
  if v_author<>(select auth.uid()) and not private.is_community_moderator(v_community_id) then
    raise exception 'Resource owner or moderator permission required';
  end if;
  if v_status not in ('pending','rejected') and not private.is_community_moderator(v_community_id) then
    raise exception 'Only moderators can delete published resources';
  end if;
  delete from public.community_resources where id=p_resource_id;
end;
$function$;

revoke all on function public.get_community_resources(uuid) from public,anon;
revoke all on function public.submit_community_resource(uuid,text,text,text,text) from public,anon;
revoke all on function public.review_community_resource(uuid,text) from public,anon;
revoke all on function public.delete_community_resource(uuid) from public,anon;
grant execute on function public.get_community_resources(uuid) to authenticated;
grant execute on function public.submit_community_resource(uuid,text,text,text,text) to authenticated;
grant execute on function public.review_community_resource(uuid,text) to authenticated;
grant execute on function public.delete_community_resource(uuid) to authenticated;
 then
    raise exception 'Resource link must be a valid HTTP or HTTPS URL';
  end if;
  if char_length(btrim(coalesce(p_category,'')))>40 then raise exception 'Resource category is too long'; end if;

  insert into public.community_resources(community_id,created_by,title,description,url,category)
  values(p_community_id,auth.uid(),btrim(p_title),coalesce(p_description,''),v_url,
    coalesce(nullif(btrim(p_category),''),'General'))
  returning id into v_id;
  return v_id;
end;
$function$;

create or replace function public.review_community_resource(
  p_resource_id uuid,
  p_decision text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare v_community_id uuid; v_status text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_decision is null or p_decision not in ('approved','rejected','removed') then raise exception 'Invalid resource decision'; end if;
  select community_id,status into v_community_id,v_status
  from public.community_resources where id=p_resource_id for update;
  if v_community_id is null then raise exception 'Resource not found'; end if;
  if not private.is_community_moderator(v_community_id) then
    raise exception 'Community moderator permission required';
  end if;
  if p_decision in ('approved','rejected') and v_status<>'pending' then
    raise exception 'Only pending resources can be reviewed';
  end if;
  if p_decision='removed' and v_status<>'approved' then
    raise exception 'Only approved resources can be removed';
  end if;
  update public.community_resources
  set status=p_decision,reviewed_by=auth.uid(),reviewed_at=now(),updated_at=now()
  where id=p_resource_id;
end;
$function$;

create or replace function public.delete_community_resource(p_resource_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare v_community_id uuid; v_author uuid; v_status text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select community_id,created_by,status into v_community_id,v_author,v_status
  from public.community_resources where id=p_resource_id for update;
  if v_community_id is null then raise exception 'Resource not found'; end if;
  if v_author<>(select auth.uid()) and not private.is_community_moderator(v_community_id) then
    raise exception 'Resource owner or moderator permission required';
  end if;
  if v_status not in ('pending','rejected') and not private.is_community_moderator(v_community_id) then
    raise exception 'Only moderators can delete published resources';
  end if;
  delete from public.community_resources where id=p_resource_id;
end;
$function$;

revoke all on function public.get_community_resources(uuid) from public,anon;
revoke all on function public.submit_community_resource(uuid,text,text,text,text) from public,anon;
revoke all on function public.review_community_resource(uuid,text) from public,anon;
revoke all on function public.delete_community_resource(uuid) from public,anon;
grant execute on function public.get_community_resources(uuid) to authenticated;
grant execute on function public.submit_community_resource(uuid,text,text,text,text) to authenticated;
grant execute on function public.review_community_resource(uuid,text) to authenticated;
grant execute on function public.delete_community_resource(uuid) to authenticated;
 then
    raise exception 'Resource link must be a valid HTTP or HTTPS URL';
  end if;
  if char_length(btrim(coalesce(p_category,'')))>40 then raise exception 'Resource category is too long'; end if;

  insert into public.community_resources(community_id,created_by,title,description,url,category)
  values(p_community_id,auth.uid(),btrim(p_title),coalesce(p_description,''),v_url,
    coalesce(nullif(btrim(p_category),''),'General'))
  returning id into v_id;
  return v_id;
end;
$function$;

create or replace function public.review_community_resource(
  p_resource_id uuid,
  p_decision text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare v_community_id uuid; v_status text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_decision is null or p_decision not in ('approved','rejected','removed') then raise exception 'Invalid resource decision'; end if;
  select community_id,status into v_community_id,v_status
  from public.community_resources where id=p_resource_id for update;
  if v_community_id is null then raise exception 'Resource not found'; end if;
  if not private.is_community_moderator(v_community_id) then
    raise exception 'Community moderator permission required';
  end if;
  if p_decision in ('approved','rejected') and v_status<>'pending' then
    raise exception 'Only pending resources can be reviewed';
  end if;
  if p_decision='removed' and v_status<>'approved' then
    raise exception 'Only approved resources can be removed';
  end if;
  update public.community_resources
  set status=p_decision,reviewed_by=auth.uid(),reviewed_at=now(),updated_at=now()
  where id=p_resource_id;
end;
$function$;

create or replace function public.delete_community_resource(p_resource_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare v_community_id uuid; v_author uuid; v_status text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select community_id,created_by,status into v_community_id,v_author,v_status
  from public.community_resources where id=p_resource_id for update;
  if v_community_id is null then raise exception 'Resource not found'; end if;
  if v_author<>(select auth.uid()) and not private.is_community_moderator(v_community_id) then
    raise exception 'Resource owner or moderator permission required';
  end if;
  if v_status not in ('pending','rejected') and not private.is_community_moderator(v_community_id) then
    raise exception 'Only moderators can delete published resources';
  end if;
  delete from public.community_resources where id=p_resource_id;
end;
$function$;

revoke all on function public.get_community_resources(uuid) from public,anon;
revoke all on function public.submit_community_resource(uuid,text,text,text,text) from public,anon;
revoke all on function public.review_community_resource(uuid,text) from public,anon;
revoke all on function public.delete_community_resource(uuid) from public,anon;
grant execute on function public.get_community_resources(uuid) to authenticated;
grant execute on function public.submit_community_resource(uuid,text,text,text,text) to authenticated;
grant execute on function public.review_community_resource(uuid,text) to authenticated;
grant execute on function public.delete_community_resource(uuid) to authenticated;
