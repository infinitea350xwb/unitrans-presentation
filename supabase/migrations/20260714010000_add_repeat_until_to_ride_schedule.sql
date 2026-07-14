-- A Ride Schedule repeats weekly on its `day` for a fixed 3-month window
-- from creation, then stops (see create_schedule.js). repeat_until is the
-- last calendar date the notification cycle should still generate a
-- Schedule Occurrence for. Defaulted server-side too, so any insert that
-- doesn't set it explicitly (seed data, older code paths) still gets a
-- sensible value instead of never repeating.
alter table public.ride_schedule
  add column repeat_until date not null default ((now() + interval '3 months')::date);
