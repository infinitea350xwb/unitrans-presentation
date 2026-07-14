-- Local-dev-only baseline schema.
--
-- The original app_user/ride_schedule/rider_schedule_time tables and their
-- RPC functions were created directly against the hosted Supabase project
-- (via the SQL editor) before this repo tracked migrations, so no migration
-- ever captured their creation. The very first tracked migration
-- (20260713000000_rename_depart_time_local_to_utc.sql) only renames a column
-- and replaces the two RPC functions on the assumption those objects already
-- exist.
--
-- This file reconstructs that pre-rename baseline solely so `supabase start`
-- / `supabase db reset` can build a working local database from scratch for
-- testing. Do NOT run `supabase db push` against the linked hosted project
-- with this file present — the hosted project already has this schema (in
-- its post-rename form) and was never linked/tracked against this migration;
-- pushing it could error or, worse, clobber the current function bodies.
-- This is local test scaffolding only.

create table if not exists public.app_user (
  id uuid primary key default gen_random_uuid(),
  email text,
  timezone text default 'America/Los_Angeles'::text,
  created_at timestamptz not null default now(),
  first_name text,
  last_name text
);

alter table public.app_user enable row level security;

create table if not exists public.ride_schedule (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_user(id),
  title text,
  origin_stop_id text not null,
  route_id text,
  direction_id text,
  notify_lead_time_min integer not null default 10,
  created_at timestamptz not null default now()
);

create table if not exists public.rider_schedule_time (
  schedule_id uuid not null references public.ride_schedule(id),
  day text not null,
  depart_time_local time without time zone,
  primary key (schedule_id, day)
);

create function public.create_schedule_with_times(
  p_user_id uuid,
  p_title text,
  p_origin_stop_id text,
  p_route_id text,
  p_direction_id text,
  p_notify_lead_time_min integer,
  p_days text[],
  p_depart_time_local time without time zone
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

  insert into rider_schedule_time (schedule_id, day, depart_time_local)
  select v_schedule_id, d, p_depart_time_local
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
  p_depart_time_local time without time zone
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

  insert into public.rider_schedule_time (schedule_id, day, depart_time_local)
  select p_schedule_id, d, p_depart_time_local
  from unnest(p_days) as d;

  return p_schedule_id;
end;
$function$;
