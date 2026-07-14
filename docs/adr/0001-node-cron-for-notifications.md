# Notification cache/notify jobs run as node-cron inside the Express API, not Supabase Edge Functions

The every-minute Prediction Cache refresh and the notifier both need a scheduled job. We considered Supabase Edge Functions triggered by `pg_cron` (keeps everything inside Supabase, decoupled from the API's own uptime/deployment) versus `node-cron` running in-process inside the existing `api/index.js` Express server.

We chose node-cron: it reuses `api/lib/umoiq.js` and `api/lib/supabase.js` directly with no second runtime (Deno) to maintain, at the cost of requiring the Express server to run on an always-on host (not viable on Vercel-style serverless, which has no persistent process). This means picking a host for the API is no longer optional/deferred — it's a prerequisite for notifications working at all.
