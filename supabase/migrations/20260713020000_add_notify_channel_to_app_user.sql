-- Notification Channel: how a rider wants to be alerted when a Ride
-- Schedule crosses its Notify Lead Time threshold (see CONTEXT.md,
-- "Notification Channel"). `phone_number`/`phone_verified_at` are deferred
-- to when SMS/phone verification is actually built (see issue #4) — this
-- migration only adds the piece needed for email-only sending.
alter table public.app_user
  add column if not exists notify_channel text not null default 'email'
    check (notify_channel in ('email', 'sms', 'both'));
