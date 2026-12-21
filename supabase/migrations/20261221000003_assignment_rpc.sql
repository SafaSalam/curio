-- Canonical server-side daily assignment.
-- Mirrors packages/scheduling/src/assignment.ts (which is used for guest mode
-- and offline fallbacks). Idempotent: existing assignments are never changed,
-- and unique constraints plus a per-user advisory lock prevent duplicates.

create or replace function public.slot_instant(p_date date, p_time time, p_tz text)
returns timestamptz
language plpgsql
stable
as $$
declare
  v_local timestamp := p_date + p_time;
  v_instant timestamptz := v_local at time zone p_tz;
  v_shift interval;
begin
  -- Nonexistent (spring-forward) times: Postgres already moves them forward by the gap.
  -- Ambiguous (fall-back) times: Postgres picks the later occurrence; we want the
  -- earlier one so deliveries are never late — the same policy as the TS client.
  foreach v_shift in array array[interval '1 hour', interval '30 minutes'] loop
    if ((v_instant - v_shift) at time zone p_tz) = v_local then
      return v_instant - v_shift;
    end if;
  end loop;
  return v_instant;
end;
$$;

create or replace function public.assign_daily_readings(p_from date default null, p_days integer default 2)
returns setof public.daily_readings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_profile public.profiles;
  v_today date;
  v_date date;
  v_slot text;
  v_pick uuid;
  v_rerun boolean;
  v_approved_count integer;
  v_window integer;
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if p_days < 1 or p_days > 14 then
    raise exception 'p_days must be between 1 and 14' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext('curio-assign:' || v_user::text));

  select * into v_profile from public.profiles where id = v_user;
  if not found then
    insert into public.profiles (id) values (v_user) returning * into v_profile;
  end if;

  v_today := (now() at time zone v_profile.timezone)::date;
  -- Only today and the future can be assigned; the past is history, not backlog.
  v_date := greatest(coalesce(p_from, v_today), v_today);

  select count(*) into v_approved_count from public.articles where editorial_status = 'approved';
  if v_approved_count = 0 then
    raise exception 'no approved articles' using errcode = 'P0002';
  end if;
  v_window := least(7, greatest(0, (v_approved_count - 2) / 2));

  -- Archive lessons that were never opened (no accumulating backlog).
  update public.daily_readings
     set status = 'missed'
   where user_id = v_user
     and status in ('scheduled', 'delivered')
     and local_date < v_today;

  for i in 0 .. p_days - 1 loop
    foreach v_slot in array array['morning', 'evening'] loop
      if exists (select 1 from public.daily_readings
                  where user_id = v_user and local_date = v_date + i and slot = v_slot) then
        continue;
      end if;

      v_rerun := false;
      with today_domains as (
        select a.topic_id from public.daily_readings d
          join public.articles a on a.id = d.article_id
         where d.user_id = v_user and d.local_date = v_date + i
      ),
      recent as (
        select a.topic_id, count(*) as n from public.daily_readings d
          join public.articles a on a.id = d.article_id
         where d.user_id = v_user and d.local_date between v_date + i - 7 and v_date + i - 1
         group by a.topic_id
      ),
      pool as (
        select a.id, a.topic_id from public.articles a
         where a.editorial_status = 'approved'
           and not exists (select 1 from public.daily_readings d where d.user_id = v_user and d.article_id = a.id)
           and not exists (select 1 from public.reading_progress p
                            where p.user_id = v_user and p.article_id = a.id and p.completed_at is not null)
      ),
      domain_pool as (
        -- Prefer domains not used today when any are available.
        select p.* from pool p
         where not exists (select 1 from today_domains t where t.topic_id = p.topic_id)
            or not exists (select 1 from pool p2 where not exists (select 1 from today_domains t where t.topic_id = p2.topic_id))
      ),
      weighted as (
        select dp.id,
               (1.0 / (1 + coalesce(r.n, 0))) / count(*) over (partition by dp.topic_id) as w
          from domain_pool dp left join recent r on r.topic_id = dp.topic_id
      )
      select id into v_pick from weighted order by -ln(1 - random()) / w limit 1;

      if v_pick is null then
        -- Library exhausted: resurface the longest-unseen article outside the recent window.
        v_rerun := true;
        select a.id into v_pick
          from public.articles a
          join lateral (select max(d.local_date) as last_date from public.daily_readings d
                         where d.user_id = v_user and d.article_id = a.id) l on true
         where a.editorial_status = 'approved'
           and not exists (select 1 from public.daily_readings d
                            where d.user_id = v_user and d.local_date = v_date + i and d.article_id = a.id)
           and (l.last_date is null or l.last_date < v_date + i - v_window)
         order by l.last_date nulls first, random()
         limit 1;
      end if;

      if v_pick is null then
        continue; -- tiny catalog: nothing distinct left for this slot
      end if;

      insert into public.daily_readings (user_id, article_id, local_date, slot, scheduled_for, is_rerun)
      values (
        v_user, v_pick, v_date + i, v_slot,
        public.slot_instant(v_date + i,
          case when v_slot = 'morning' then v_profile.morning_delivery_time else v_profile.evening_delivery_time end,
          v_profile.timezone),
        v_rerun)
      on conflict do nothing;
      v_pick := null;
    end loop;
  end loop;

  return query
    select * from public.daily_readings
     where user_id = v_user and local_date between v_date and v_date + p_days - 1
     order by local_date, slot desc; -- 'morning' > 'evening' alphabetically
end;
$$;

revoke all on function public.assign_daily_readings(date, integer) from public, anon;
grant execute on function public.assign_daily_readings(date, integer) to authenticated;

-- Recalculate canonical delivery instants when the user changes timezone or times.
create or replace function public.reschedule_after_profile_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.timezone is distinct from old.timezone
     or new.morning_delivery_time is distinct from old.morning_delivery_time
     or new.evening_delivery_time is distinct from old.evening_delivery_time then
    update public.daily_readings d
       set scheduled_for = public.slot_instant(
             d.local_date,
             case when d.slot = 'morning' then new.morning_delivery_time else new.evening_delivery_time end,
             new.timezone)
     where d.user_id = new.id
       and d.status = 'scheduled'
       and d.local_date >= (now() at time zone new.timezone)::date - 1;
  end if;
  return new;
end;
$$;

create trigger profiles_reschedule after update on public.profiles
  for each row execute function public.reschedule_after_profile_change();
