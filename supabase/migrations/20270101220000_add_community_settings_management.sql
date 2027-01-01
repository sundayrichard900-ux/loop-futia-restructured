-- Community owners can update descriptive settings without changing privacy boundaries.
create table if not exists public.community_settings_audit (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  actor_id uuid not null references public.profiles(id) on delete cascade,
  previous_values jsonb not null,
  new_values jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists community_settings_audit_created_idx
  on public.community_settings_audit(community_id,created_at desc);

revoke update on public.communities from public,anon,authenticated;

alter table public.community_settings_audit enable row level security;
revoke all on public.community_settings_audit from public,anon,authenticated;
grant select on public.community_settings_audit to authenticated;
create policy "Community moderators read settings audit"
on public.community_settings_audit
for select to authenticated
using (private.is_community_moderator(community_id));

create or replace function public.update_community_details(
  p_community_id uuid,
  p_name text,
  p_description text,
  p_category text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare
  v_actor uuid := auth.uid();
  v_previous jsonb;
  v_new jsonb;
  v_name text := btrim(coalesce(p_name,''));
  v_description text := btrim(coalesce(p_description,''));
  v_category text := btrim(coalesce(p_category,''));
begin
  if v_actor is null then raise exception 'Authentication required'; end if;
  if char_length(v_name) not between 2 and 70 then
    raise exception 'Community name must be 2–70 characters';
  end if;
  if char_length(v_description)>500 then raise exception 'Description must be 500 characters or fewer'; end if;
  if char_length(v_category)>40 then raise exception 'Category must be 40 characters or fewer'; end if;

  select jsonb_build_object('name',c.name,'description',c.description,'category',c.category)
  into v_previous
  from public.communities c
  join public.community_members cm
    on cm.community_id=c.id and cm.user_id=v_actor
    and cm.status='active' and cm.role='owner'
  where c.id=p_community_id
  for update of c;

  if not found then raise exception 'Only the active community owner can edit community details'; end if;

  v_new := jsonb_build_object(
    'name',v_name,
    'description',v_description,
    'category',coalesce(nullif(v_category,''),'General')
  );

  update public.communities
  set name=v_name,
      description=v_description,
      category=coalesce(nullif(v_category,''),'General')
  where id=p_community_id;

  if v_previous is distinct from v_new then
    insert into public.community_settings_audit(community_id,actor_id,previous_values,new_values)
    values(p_community_id,v_actor,v_previous,v_new);
  end if;
end;
$function$;

revoke all on function public.update_community_details(uuid,text,text,text) from public,anon;
grant execute on function public.update_community_details(uuid,text,text,text) to authenticated;
