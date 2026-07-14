const cron = require('node-cron');
const supabase = require('./supabase');
const notifier = require('./notifier');
const { fetchMockPredictions } = require('./mockPredictions');
const { occurrenceDepartureUtc, davisNow } = require('./localTime');

// One cron tick (60s) of grace past Departure Time in which a closing
// Watch Window is still evaluated, so there's a tick where "the window
// just closed" can actually be observed (see issue #6).
const GRACE_MS = 60 * 1000;

// A live UmoIQ prediction has no history — "was a matching prediction ever
// seen during this occurrence's Watch Window" (issue #6) can't be
// reconstructed from a single point-in-time call. Tracked in-process
// instead; cleared as soon as an occurrence resolves, so it never grows
// past the number of occurrences currently inside their window/grace tick.
// Lost on process restart — acceptable for the single in-process cron job
// this feature runs as (ADR-0001).
const matchSeenByOccurrence = new Map();

function occurrenceKey(scheduleId, occurrenceDate) {
  return `${scheduleId}:${occurrenceDate}`;
}

// One tick of the notification-cycle orchestrator: finds every Schedule
// Occurrence currently inside its Watch Window (or the grace tick right
// after it closes), checks for a matching prediction, and sends exactly one
// alert per occurrence — an Arrival Alert if the prediction crosses the
// Notify Lead Time threshold, or a No-Prediction Alert if the window closes
// having never seen a matching prediction (see CONTEXT.md "Watch Window",
// "Arrival Alert", "No-Prediction Alert", issues #5/#6).
async function runNotificationCycle(now = new Date()) {
  const { weekday, occurrenceDate } = davisNow(now);

  const { data: rows, error } = await supabase
    .from('ride_schedule')
    .select(
      `id, route_id, direction_id, origin_stop_id, notify_lead_time_min, depart_time_utc,
       app_user ( id, email, notify_channel )`
    )
    .eq('day', weekday)
    .gte('repeat_until', occurrenceDate); // stop generating occurrences once the 3-month repeat window has passed

  if (error) throw error;

  for (const schedule of rows) {
    await evaluateOccurrence(schedule, occurrenceDate, now);
  }
}

async function evaluateOccurrence(schedule, occurrenceDate, now) {
  const rider = schedule.app_user;
  const leadTimeMin = schedule.notify_lead_time_min;

  const departureUtc = occurrenceDepartureUtc(occurrenceDate, schedule.depart_time_utc);
  const windowMs = Math.max(2 * leadTimeMin, 15) * 60 * 1000;
  const windowStart = departureUtc.getTime() - windowMs;
  const windowEnd = departureUtc.getTime();
  const nowMs = now.getTime();

  const inWatchWindow = nowMs >= windowStart && nowMs <= windowEnd;
  const windowJustClosed = nowMs > windowEnd && nowMs <= windowEnd + GRACE_MS;
  if (!inWatchWindow && !windowJustClosed) return;

  const key = occurrenceKey(schedule.id, occurrenceDate);

  if (await hasNotification(schedule.id, occurrenceDate)) {
    matchSeenByOccurrence.delete(key);
    return;
  }

  const prediction = await findSoonestPrediction({
    routeId: schedule.route_id,
    stopId: schedule.origin_stop_id,
    directionId: schedule.direction_id,
  });
  if (prediction) matchSeenByOccurrence.set(key, true);

  if (inWatchWindow && prediction && prediction.minutes <= leadTimeMin) {
    await sendAlert(rider, {
      subject: `Your ${schedule.route_id} bus is arriving soon`,
      body: `Your route ${schedule.route_id} bus at stop ${schedule.origin_stop_id} arrives in about ${prediction.minutes} minute(s).`,
    });
    await recordNotification(schedule.id, occurrenceDate, 'arrival');
    matchSeenByOccurrence.delete(key);
    return;
  }

  if (windowJustClosed) {
    if (!matchSeenByOccurrence.has(key)) {
      await sendAlert(rider, {
        subject: `No prediction found for your ${schedule.route_id} bus`,
        body: `We never saw live arrival data for route ${schedule.route_id} at stop ${schedule.origin_stop_id} before your scheduled departure — it may not be running today.`,
      });
      await recordNotification(schedule.id, occurrenceDate, 'no_prediction');
    }
    matchSeenByOccurrence.delete(key);
  }
}

// Every rider is currently email-only in practice: SMS delivery requires a
// verified phone number (issue #4's SNS half), which doesn't exist yet, so
// there is no verified phone to fall back to regardless of notify_channel.
// Revisit once phone verification is built.
async function sendAlert(rider, { subject, body }) {
  await notifier.send({ channel: 'email', to: rider.email, subject, body });
}

async function hasNotification(scheduleId, occurrenceDate) {
  const { data, error } = await supabase
    .from('notification_log')
    .select('schedule_id')
    .eq('schedule_id', scheduleId)
    .eq('occurrence_date', occurrenceDate)
    .maybeSingle();

  if (error) throw error;
  return Boolean(data);
}

async function recordNotification(scheduleId, occurrenceDate, alertType) {
  const { error } = await supabase.from('notification_log').insert({
    schedule_id: scheduleId,
    occurrence_date: occurrenceDate,
    alert_type: alertType,
  });
  // 23505 = unique_violation: a concurrent tick already recorded this
  // occurrence between our hasNotification check and this insert — that's
  // the dedup working as intended, not a real error.
  if (error && error.code !== '23505') throw error;
}

// Coarse Route Direction match: schedule.direction_id is stored stripped of
// UmoIQ's `_varN` loop-tail-variant suffix (e.g. "B_0", not "B_0_var1") —
// see ADR-0006 — so a live prediction on any variant of that same coarse
// direction counts as a match.
function coarseDirection(directionId) {
  return directionId ? String(directionId).split("_var")[0] : directionId;
}

// No cache, no dedup (see ADR-0005): every occurrence in the window makes
// its own prediction call each tick, even if another occurrence shares the
// same route/stop. Uses mockPredictions.js instead of a live UmoIQ call
// while Unitrans buses aren't running — swap back to umoiq.js's umoiqFetch
// once they resume.
async function findSoonestPrediction({ routeId, stopId, directionId }) {
  const bundles = await fetchMockPredictions({ routeId, stopId, directionId });
  if (!Array.isArray(bundles)) return null;

  const scheduleCoarseDirection = coarseDirection(directionId);
  const matches = bundles
    .flatMap((bundle) => (Array.isArray(bundle.values) ? bundle.values : []))
    .filter((prediction) => coarseDirection(prediction.direction?.id) === scheduleCoarseDirection);
  if (matches.length === 0) return null;

  return matches.reduce((soonest, prediction) =>
    !soonest || prediction.minutes < soonest.minutes ? prediction : soonest
  , null);
}

function _resetForTests() {
  matchSeenByOccurrence.clear();
}

// Runs inside the existing Express process (see ADR-0001) on a per-minute
// tick, matching the notification cycle's own granularity (GRACE_MS).
function startNotificationCycleJob() {
  return cron.schedule('* * * * *', () => {
    runNotificationCycle().catch((error) => {
      console.error('Notification cycle failed:', error);
    });
  });
}

module.exports = { runNotificationCycle, startNotificationCycleJob, _resetForTests };
