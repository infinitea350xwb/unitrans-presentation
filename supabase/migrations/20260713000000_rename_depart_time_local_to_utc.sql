alter table public.rider_schedule_time
  rename column depart_time_local to depart_time_utc;

drop function if exists public.create_schedule_with_times(uuid, text, text, text, text, integer, text[], time without time zone);
drop function if exists public.update_schedule_with_times(uuid, uuid, text, text, text, text, integer, text[], time without time zone);

create function public.create_schedule_with_times(
  p_user_id uuid,
  p_title text,
  p_origin_stop_id text,
  p_route_id text,
  p_direction_id text,
  p_notify_lead_time_min integer,
  p_days text[],
  p_depart_time_utc time without time zone
) returns uuid
language plpgsql
as $function$
declare
  v_schedule_id uuid;
begin
  insert into ride_schedule (
    user_id, title, origin_stop_id, route_id, direction_id, notify_lead_time_min
  ) values (
    p_user_id, p_title, p_origin_stop_id, p_route_id, p_direction_id, p_notify_lead_time_min
  )
  returning id into v_schedule_id;

  insert into rider_schedule_time (schedule_id, day, depart_time_utc)
  select v_schedule_id, d, p_depart_time_utc
  from unnest(p_days) as d;

  return v_schedule_id;
end;
$function$;

create function public.update_schedule_with_times(
  p_user_id uuid,
  p_schedule_id uuid,
  p_title text,
  p_origin_stop_id text,
  p_route_id text,
  p_direction_id text,
  p_notify_lead_time_min integer,
  p_days text[],
  p_depart_time_utc time without time zone
) returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_updated_id uuid;
begin
  update public.ride_schedule
  set
    title = p_title,
    origin_stop_id = p_origin_stop_id,
    route_id = p_route_id,
    direction_id = p_direction_id,
    notify_lead_time_min = p_notify_lead_time_min
  where id = p_schedule_id
    and user_id = p_user_id
  returning id into v_updated_id;

  if v_updated_id is null then
    raise exception 'Schedule not found or not owned by user';
  end if;

  delete from public.rider_schedule_time
  where schedule_id = p_schedule_id;

  insert into public.rider_schedule_time (schedule_id, day, depart_time_utc)
  select p_schedule_id, d, p_depart_time_utc
  from unnest(p_days) as d;

  return p_schedule_id;
end;
$function$;
