-- app_user/ride_schedule/rider_schedule_time were originally created via the
-- hosted Supabase dashboard, which grants service_role privileges by
-- default. Locally, these tables came from the reconstructed baseline
-- migration instead, so service_role never got the grant — the
-- notification-cycle orchestrator (issue #5) needs read access to all
-- three to evaluate Schedule Occurrences.
grant select, insert, update, delete on public.app_user to service_role;
grant select, insert, update, delete on public.ride_schedule to service_role;
grant select, insert, update, delete on public.rider_schedule_time to service_role;
