const supabase = require('./supabase');
const { localToUtc } = require('./localTime');

const REPEAT_MONTHS = 3;

// A Ride Schedule repeats weekly on its `day` for REPEAT_MONTHS months from
// creation, then stops — repeat_until is the last calendar date the
// notification cycle should still generate a Schedule Occurrence for (see
// notificationCycle.js).
function repeatUntil(from) {
  const until = new Date(from);
  until.setUTCMonth(until.getUTCMonth() + REPEAT_MONTHS);
  return until.toISOString().slice(0, 10); // YYYY-MM-DD
}

// Inserts a new Ride Schedule that repeats weekly for 3 months from now.
// Assumes day/depart_time_local have already been validated by the caller.
async function createSchedule({
  userId,
  title,
  originStopId,
  routeId,
  directionId,
  notifyLeadTimeMin,
  day,
  departTimeLocal,
}) {
  const { data, error } = await supabase
    .from('ride_schedule')
    .insert({
      user_id: userId,
      title,
      origin_stop_id: originStopId,
      route_id: routeId,
      direction_id: directionId,
      notify_lead_time_min: notifyLeadTimeMin,
      day,
      depart_time_utc: localToUtc(departTimeLocal),
      repeat_until: repeatUntil(new Date()),
    })
    .select();

  if (error) throw error;
  return data[0];
}

module.exports = { createSchedule, repeatUntil };
