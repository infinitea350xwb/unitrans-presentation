-- notification_log: dedup record for the notification-cycle orchestrator
-- (see CONTEXT.md "Schedule Occurrence", ADR-driven issues #5/#6). Keyed by
-- (schedule_id, occurrence_date) so at most one alert — of either type —
-- is ever sent per occurrence, even across many consecutive cron ticks.
create table if not exists public.notification_log (
  schedule_id uuid not null references public.ride_schedule(id),
  occurrence_date date not null,
  alert_type text not null check (alert_type in ('arrival', 'no_prediction')),
  notified_at timestamptz not null default now(),
  primary key (schedule_id, occurrence_date)
);

-- No policies: written only by the in-process cron orchestrator using the
-- service role key.
alter table public.notification_log enable row level security;

grant select, insert, update, delete on public.notification_log to service_role;
