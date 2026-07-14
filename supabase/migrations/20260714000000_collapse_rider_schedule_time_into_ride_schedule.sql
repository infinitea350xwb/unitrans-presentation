-- A Ride Schedule now covers exactly one day, so day + depart_time_utc move
-- onto ride_schedule directly and rider_schedule_time is retired.
--
-- Existing ride_schedule rows that had more than one rider_schedule_time row
-- (i.e. were set up for multiple days) keep only one arbitrary day/time —
-- picked here as the earliest day in Monday-first weekday order — and the
-- rest are dropped. This is a lossy backfill, accepted because this data is
-- local-dev-only.
alter table public.ride_schedule
  add column day text,
  add column depart_time_utc time without time zone;

with first_time as (
  select distinct on (schedule_id) schedule_id, day, depart_time_utc
  from public.rider_schedule_time
  order by schedule_id,
    array_position(
      array['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
      day
    )
)
update public.ride_schedule rs
set day = ft.day,
    depart_time_utc = ft.depart_time_utc
from first_time ft
where rs.id = ft.schedule_id;

alter table public.ride_schedule
  add constraint ride_schedule_day_check check (
    day in ('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday')
  );

drop function if exists public.create_schedule_with_times(uuid, text, text, text, text, integer, text[], time without time zone);
drop function if exists public.update_schedule_with_times(uuid, uuid, text, text, text, text, integer, text[], time without time zone);

drop table public.rider_schedule_time;
