alter table public.profiles
  add column if not exists onboarding_completed boolean not null default false;

create or replace function public.complete_onboarding(p_interests text[] default '{}'::text[])
returns void language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_user uuid := auth.uid(); v_count integer;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select count(distinct interest) into v_count from unnest(coalesce(p_interests,'{}'::text[])) interest;
  if v_count > 18 then raise exception 'Too many interests selected'; end if;
  delete from public.user_interests where user_id=v_user;
  insert into public.user_interests(user_id,interest)
  select v_user,interest from (
    select distinct btrim(value) as interest from unnest(coalesce(p_interests,'{}'::text[])) value
  ) selected
  where char_length(interest) between 1 and 40;
  update public.profiles set onboarding_completed=true where id=v_user;
end;
$$;
revoke all on function public.complete_onboarding(text[]) from public,anon;
grant execute on function public.complete_onboarding(text[]) to authenticated;
