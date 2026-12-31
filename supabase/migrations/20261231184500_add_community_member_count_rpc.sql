create or replace function public.get_community_member_counts(p_community_ids uuid[])
returns table(community_id uuid,member_count bigint)
language sql stable security definer
set search_path = pg_catalog, public, auth, private
as $$
  select c.id, count(cm.user_id)
  from public.communities c
  left join public.community_members cm on cm.community_id=c.id and cm.status='active'
  where c.id = any(coalesce(p_community_ids,'{}'::uuid[]))
    and (c.privacy='open' or private.is_community_member(c.id) or private.is_community_moderator(c.id))
  group by c.id;
$$;
revoke all on function public.get_community_member_counts(uuid[]) from public,anon;
grant execute on function public.get_community_member_counts(uuid[]) to authenticated;
