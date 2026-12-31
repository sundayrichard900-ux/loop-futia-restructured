create or replace function public.complete_onboarding(p_interests text[] default '{}'::text[])
returns void language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_user uuid := auth.uid(); v_count integer;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select count(distinct interest) into v_count from unnest(coalesce(p_interests,'{}'::text[])) interest;
  if v_count > 18 then raise exception 'Too many interests selected'; end if;
  if v_count > 0 then
    delete from public.user_interests where user_id=v_user;
    insert into public.user_interests(user_id,interest)
    select v_user,interest from (
      select distinct btrim(value) as interest from unnest(coalesce(p_interests,'{}'::text[])) value
    ) selected
    where char_length(interest) between 1 and 40;
  end if;
  update public.profiles set onboarding_completed=true where id=v_user;
end;
$$;
revoke all on function public.complete_onboarding(text[]) from public,anon;
grant execute on function public.complete_onboarding(text[]) to authenticated;
