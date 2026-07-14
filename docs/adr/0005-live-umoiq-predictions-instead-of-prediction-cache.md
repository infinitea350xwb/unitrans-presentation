# Notification cycle queries UmoIQ live per occurrence instead of a per-minute Prediction Cache

ADR-0001 introduced a per-minute `prediction_cache` table, refreshed by one batched bulk UmoIQ `nstops` call, specifically to avoid hammering UmoIQ with one call per stop. For this presentation-prototype branch we removed that cache: `notificationCycle.js` now calls UmoIQ directly per occurrence during each tick, and the cron job, `predictionCache.js`, `routeStopSet.js` (its only consumer), and their tests were deleted. We chose simplicity over efficiency — fewer moving parts to explain live outweighs the cost of redundant UmoIQ calls at this scale.

Consequences, deliberately accepted rather than engineered around:
- No dedup: occurrences sharing a route/stop each make their own UmoIQ call per tick.
- A UmoIQ failure for one occurrence still propagates and aborts the rest of that tick's loop (unchanged from the prior Supabase-read failure mode, but now hitting a less reliable third-party call).
- The `prediction_cache` Supabase table itself was left in place, unused — no migration was run to drop it.

This does not scale past a handful of demo schedules; if this app grows past the prototype stage, reintroduce a shared cache (e.g. restore this branch's predecessor) before UmoIQ call volume becomes a problem.
