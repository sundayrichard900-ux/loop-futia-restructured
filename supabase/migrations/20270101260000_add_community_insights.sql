-- Aggregate-only community analytics; no member-level activity is exposed.
create or replace function public.get_community_insights(
  p_community_id uuid,
  p_days integer default 30
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare
  v_result jsonb;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_days is null or p_days not between 7 and 90 then
    raise exception 'Analytics period must be between 7 and 90 days';
  end if;
  if not private.is_community_moderator(p_community_id) then
    raise exception 'Community moderator permission required';
  end if;

  select jsonb_build_object(
    'period_days',p_days,
    'member_count',(
      select count(*) from public.community_members cm
      where cm.community_id=p_community_id and cm.status='active'
    ),
    'new_members',(
      select count(*) from public.community_members cm
      where cm.community_id=p_community_id and cm.status='active'
        and cm.joined_at>=now()-(p_days||' days')::interval
    ),
    'posts',(
      select count(*) from public.posts p
      where p.community_id=p_community_id and p.created_at>=now()-(p_days||' days')::interval
    ),
    'comments',(
      select count(*) from public.comments c
      join public.posts p on p.id=c.post_id
      where p.community_id=p_community_id and c.created_at>=now()-(p_days||' days')::interval
    ),
    'likes',(
      select count(*) from public.post_likes l
      join public.posts p on p.id=l.post_id
      where p.community_id=p_community_id and l.created_at>=now()-(p_days||' days')::interval
    ),
    'upcoming_events',(
      select count(*) from public.community_events e
      where e.community_id=p_community_id and e.status='scheduled' and e.starts_at>now()
    ),
    'going_rsvps',(
      select count(*) from public.community_event_rsvps r
      join public.community_events e on e.id=r.event_id
      where e.community_id=p_community_id and e.status='scheduled'
        and e.starts_at>now() and r.response='going'
    ),
    'daily_activity',coalesce((
      select jsonb_agg(jsonb_build_object(
        'date',d.day::date,
        'posts',coalesce(p.post_count,0),
        'comments',coalesce(c.comment_count,0)
      ) order by d.day)
      from generate_series(
        (current_date-(p_days-1))::timestamp,
        current_date::timestamp,
        interval '1 day'
      ) as d(day)
      left join lateral (
        select count(*) as post_count from public.posts p
        where p.community_id=p_community_id
          and p.created_at>=d.day and p.created_at<d.day+interval '1 day'
      ) p on true
      left join lateral (
        select count(*) as comment_count
        from public.comments c join public.posts p on p.id=c.post_id
        where p.community_id=p_community_id
          and c.created_at>=d.day and c.created_at<d.day+interval '1 day'
      ) c on true
    ),'[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$function$;

revoke all on function public.get_community_insights(uuid,integer) from public,anon;
grant execute on function public.get_community_insights(uuid,integer) to authenticated;
