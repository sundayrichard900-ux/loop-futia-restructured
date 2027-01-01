-- Community events are scoped to community visibility and active membership.
create table public.community_events (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 100),
  description text not null default '' check (char_length(description) <= 2000),
  starts_at timestamptz not null,
  ends_at timestamptz,
  location text not null default '' check (char_length(location) <= 200),
  online_url text not null default '' check (char_length(online_url) <= 500),
  capacity integer check (capacity is null or capacity between 1 and 10000),
  status text not null default 'scheduled' check (status in ('scheduled','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at)
);
create index community_events_community_starts_idx
  on public.community_events(community_id,starts_at desc,id desc);
create index community_events_status_starts_idx
  on public.community_events(status,starts_at);

create table public.community_event_rsvps (
  event_id uuid not null references public.community_events(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  response text not null check (response in ('going','interested','not_going')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key(event_id,user_id)
);
create index community_event_rsvps_response_idx
  on public.community_event_rsvps(event_id,response);

alter table public.community_events enable row level security;
alter table public.community_event_rsvps enable row level security;
revoke all on public.community_events,public.community_event_rsvps from public,anon,authenticated;

create or replace function public.get_community_events(p_community_id uuid)
returns table (
  event_id uuid,
  community_id uuid,
  created_by uuid,
  title text,
  description text,
  starts_at timestamptz,
  ends_at timestamptz,
  location text,
  online_url text,
  capacity integer,
  event_status text,
  created_at timestamptz,
  going_count bigint,
  interested_count bigint,
  viewer_response text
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
  select e.id,e.community_id,e.created_by,e.title,e.description,e.starts_at,e.ends_at,
    e.location,e.online_url,e.capacity,e.status,e.created_at,
    count(r.user_id) filter(where r.response='going'),
    count(r.user_id) filter(where r.response='interested'),
    max(r.response) filter(where r.user_id=(select auth.uid()))
  from public.community_events e
  left join public.community_event_rsvps r on r.event_id=e.id
  where e.community_id=p_community_id
  group by e.id
  order by e.starts_at asc,e.created_at desc;
end;
$function$;

create or replace function public.create_community_event(
  p_community_id uuid,
  p_title text,
  p_description text,
  p_starts_at timestamptz,
  p_ends_at timestamptz default null,
  p_location text default '',
  p_online_url text default '',
  p_capacity integer default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not private.is_community_moderator(p_community_id) then
    raise exception 'Community moderator permission required';
  end if;
  if char_length(btrim(coalesce(p_title,''))) not between 3 and 100 then
    raise exception 'Event title must be 3–100 characters';
  end if;
  if char_length(coalesce(p_description,''))>2000 then raise exception 'Event description is too long'; end if;
  if p_starts_at is null or p_starts_at<=now() then raise exception 'Event must start in the future'; end if;
  if p_ends_at is not null and p_ends_at<=p_starts_at then raise exception 'Event end must be after its start'; end if;
  if char_length(coalesce(p_location,''))>200 or char_length(coalesce(p_online_url,''))>500 then
    raise exception 'Event location or link is too long';
  end if;
  if coalesce(p_online_url,'')<>'' and p_online_url !~* '^https?://[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]{1,5})?([/?#][^[:space:]]*)?$'Online event link must use http or https';
  end if;
  if p_capacity is not null and p_capacity not between 1 and 10000 then raise exception 'Invalid event capacity'; end if;

  insert into public.community_events(
    community_id,created_by,title,description,starts_at,ends_at,location,online_url,capacity
  ) values (
    p_community_id,auth.uid(),btrim(p_title),coalesce(p_description,''),p_starts_at,p_ends_at,
    coalesce(p_location,''),coalesce(p_online_url,''),p_capacity
  ) returning id into v_id;
  return v_id;
end;
$function$;

create or replace function public.update_community_event(
  p_event_id uuid,
  p_title text,
  p_description text,
  p_starts_at timestamptz,
  p_ends_at timestamptz default null,
  p_location text default '',
  p_online_url text default '',
  p_capacity integer default null
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare v_community_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select community_id into v_community_id from public.community_events where id=p_event_id for update;
  if v_community_id is null then raise exception 'Event not found'; end if;
  if not private.is_community_moderator(v_community_id) then
    raise exception 'Community moderator permission required';
  end if;
  if char_length(btrim(coalesce(p_title,''))) not between 3 and 100 then
    raise exception 'Event title must be 3–100 characters';
  end if;
  if char_length(coalesce(p_description,''))>2000 then raise exception 'Event description is too long'; end if;
  if p_starts_at is null or p_starts_at<=now() then raise exception 'Event must start in the future'; end if;
  if p_ends_at is not null and p_ends_at<=p_starts_at then raise exception 'Event end must be after its start'; end if;
  if char_length(coalesce(p_location,''))>200 or char_length(coalesce(p_online_url,''))>500 then
    raise exception 'Event location or link is too long';
  end if;
  if p_capacity is not null and p_capacity not between 1 and 10000 then raise exception 'Invalid event capacity'; end if;
  if p_online_url is not null and p_online_url<>'' and p_online_url !~* '^https?://[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]{1,5})?([/?#][^[:space:]]*)?$' then
    raise exception 'Online event link must use http or https';
  end if;
  if p_capacity is not null and (
    select count(*) from public.community_event_rsvps
    where event_id=p_event_id and response='going'
  ) > p_capacity then
    raise exception 'Capacity cannot be lower than current confirmed RSVPs';
  end if;

  update public.community_events
  set title=btrim(p_title),description=coalesce(p_description,''),starts_at=p_starts_at,
      ends_at=p_ends_at,location=coalesce(p_location,''),online_url=coalesce(p_online_url,''),
      capacity=p_capacity,updated_at=now()
  where id=p_event_id and status='scheduled';
  if not found then raise exception 'Cancelled events cannot be edited'; end if;
end;
$function$;

create or replace function public.cancel_community_event(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare v_community_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select community_id into v_community_id from public.community_events where id=p_event_id for update;
  if v_community_id is null then raise exception 'Event not found'; end if;
  if not private.is_community_moderator(v_community_id) then
    raise exception 'Community moderator permission required';
  end if;
  update public.community_events set status='cancelled',updated_at=now() where id=p_event_id;
end;
$function$;

create or replace function public.set_community_event_rsvp(
  p_event_id uuid,
  p_response text
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare
  v_event public.community_events;
  v_existing text;
  v_going_count integer;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_response is null or p_response not in ('going','interested','not_going') then raise exception 'Invalid RSVP response'; end if;
  select * into v_event from public.community_events where id=p_event_id for update;
  if v_event.id is null then raise exception 'Event not found'; end if;
  if v_event.status<>'scheduled' then raise exception 'This event is cancelled'; end if;
  if v_event.starts_at<=now() then raise exception 'RSVPs are closed for this event'; end if;
  if not private.is_community_member(v_event.community_id) then
    raise exception 'Join this community before responding';
  end if;

  select response into v_existing from public.community_event_rsvps
  where event_id=p_event_id and user_id=auth.uid();
  if p_response='going' and v_existing is distinct from 'going' and v_event.capacity is not null then
    select count(*) into v_going_count from public.community_event_rsvps
    where event_id=p_event_id and response='going';
    if v_going_count>=v_event.capacity then raise exception 'This event is full'; end if;
  end if;

  insert into public.community_event_rsvps(event_id,user_id,response)
  values(p_event_id,auth.uid(),p_response)
  on conflict(event_id,user_id) do update
  set response=excluded.response,updated_at=now();
  return p_response;
end;
$function$;

revoke all on function public.get_community_events(uuid) from public,anon;
revoke all on function public.create_community_event(uuid,text,text,timestamptz,timestamptz,text,text,integer) from public,anon;
revoke all on function public.update_community_event(uuid,text,text,timestamptz,timestamptz,text,text,integer) from public,anon;
revoke all on function public.cancel_community_event(uuid) from public,anon;
revoke all on function public.set_community_event_rsvp(uuid,text) from public,anon;
grant execute on function public.get_community_events(uuid) to authenticated;
grant execute on function public.create_community_event(uuid,text,text,timestamptz,timestamptz,text,text,integer) to authenticated;
grant execute on function public.update_community_event(uuid,text,text,timestamptz,timestamptz,text,text,integer) to authenticated;
grant execute on function public.cancel_community_event(uuid) to authenticated;
grant execute on function public.set_community_event_rsvp(uuid,text) to authenticated;
 then
    raise exception 'Online event link must use http or https';
  end if;
  if p_capacity is not null and p_capacity not between 1 and 10000 then raise exception 'Invalid event capacity'; end if;

  insert into public.community_events(
    community_id,created_by,title,description,starts_at,ends_at,location,online_url,capacity
  ) values (
    p_community_id,auth.uid(),btrim(p_title),coalesce(p_description,''),p_starts_at,p_ends_at,
    coalesce(p_location,''),coalesce(p_online_url,''),p_capacity
  ) returning id into v_id;
  return v_id;
end;
$function$;

create or replace function public.update_community_event(
  p_event_id uuid,
  p_title text,
  p_description text,
  p_starts_at timestamptz,
  p_ends_at timestamptz default null,
  p_location text default '',
  p_online_url text default '',
  p_capacity integer default null
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare v_community_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select community_id into v_community_id from public.community_events where id=p_event_id for update;
  if v_community_id is null then raise exception 'Event not found'; end if;
  if not private.is_community_moderator(v_community_id) then
    raise exception 'Community moderator permission required';
  end if;
  if char_length(btrim(coalesce(p_title,''))) not between 3 and 100 then
    raise exception 'Event title must be 3–100 characters';
  end if;
  if char_length(coalesce(p_description,''))>2000 then raise exception 'Event description is too long'; end if;
  if p_starts_at is null or p_starts_at<=now() then raise exception 'Event must start in the future'; end if;
  if p_ends_at is not null and p_ends_at<=p_starts_at then raise exception 'Event end must be after its start'; end if;
  if char_length(coalesce(p_location,''))>200 or char_length(coalesce(p_online_url,''))>500 then
    raise exception 'Event location or link is too long';
  end if;
  if p_capacity is not null and p_capacity not between 1 and 10000 then raise exception 'Invalid event capacity'; end if;
  if p_online_url is not null and p_online_url<>'' and p_online_url !~* '^https?://[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]{1,5})?([/?#][^[:space:]]*)?$' then
    raise exception 'Online event link must use http or https';
  end if;
  if p_capacity is not null and (
    select count(*) from public.community_event_rsvps
    where event_id=p_event_id and response='going'
  ) > p_capacity then
    raise exception 'Capacity cannot be lower than current confirmed RSVPs';
  end if;

  update public.community_events
  set title=btrim(p_title),description=coalesce(p_description,''),starts_at=p_starts_at,
      ends_at=p_ends_at,location=coalesce(p_location,''),online_url=coalesce(p_online_url,''),
      capacity=p_capacity,updated_at=now()
  where id=p_event_id and status='scheduled';
  if not found then raise exception 'Cancelled events cannot be edited'; end if;
end;
$function$;

create or replace function public.cancel_community_event(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare v_community_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select community_id into v_community_id from public.community_events where id=p_event_id for update;
  if v_community_id is null then raise exception 'Event not found'; end if;
  if not private.is_community_moderator(v_community_id) then
    raise exception 'Community moderator permission required';
  end if;
  update public.community_events set status='cancelled',updated_at=now() where id=p_event_id;
end;
$function$;

create or replace function public.set_community_event_rsvp(
  p_event_id uuid,
  p_response text
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare
  v_event public.community_events;
  v_existing text;
  v_going_count integer;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_response is null or p_response not in ('going','interested','not_going') then raise exception 'Invalid RSVP response'; end if;
  select * into v_event from public.community_events where id=p_event_id for update;
  if v_event.id is null then raise exception 'Event not found'; end if;
  if v_event.status<>'scheduled' then raise exception 'This event is cancelled'; end if;
  if v_event.starts_at<=now() then raise exception 'RSVPs are closed for this event'; end if;
  if not private.is_community_member(v_event.community_id) then
    raise exception 'Join this community before responding';
  end if;

  select response into v_existing from public.community_event_rsvps
  where event_id=p_event_id and user_id=auth.uid();
  if p_response='going' and v_existing is distinct from 'going' and v_event.capacity is not null then
    select count(*) into v_going_count from public.community_event_rsvps
    where event_id=p_event_id and response='going';
    if v_going_count>=v_event.capacity then raise exception 'This event is full'; end if;
  end if;

  insert into public.community_event_rsvps(event_id,user_id,response)
  values(p_event_id,auth.uid(),p_response)
  on conflict(event_id,user_id) do update
  set response=excluded.response,updated_at=now();
  return p_response;
end;
$function$;

revoke all on function public.get_community_events(uuid) from public,anon;
revoke all on function public.create_community_event(uuid,text,text,timestamptz,timestamptz,text,text,integer) from public,anon;
revoke all on function public.update_community_event(uuid,text,text,timestamptz,timestamptz,text,text,integer) from public,anon;
revoke all on function public.cancel_community_event(uuid) from public,anon;
revoke all on function public.set_community_event_rsvp(uuid,text) from public,anon;
grant execute on function public.get_community_events(uuid) to authenticated;
grant execute on function public.create_community_event(uuid,text,text,timestamptz,timestamptz,text,text,integer) to authenticated;
grant execute on function public.update_community_event(uuid,text,text,timestamptz,timestamptz,text,text,integer) to authenticated;
grant execute on function public.cancel_community_event(uuid) to authenticated;
grant execute on function public.set_community_event_rsvp(uuid,text) to authenticated;
