const FIXED_OFFSET_HOURS = 8; // Davis (America/Los_Angeles) standard time, UTC-8. See ADR-0004.

function parseTime(value) {
  const [h, m = '0', s = '0'] = String(value).split(':');
  return {
    hours: Number(h),
    minutes: Number(m),
    seconds: Number(s),
  };
}

function formatTime({ hours, minutes, seconds }) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

function shiftHours(value, deltaHours) {
  const { hours, minutes, seconds } = parseTime(value);
  const shifted = ((hours + deltaHours) % 24 + 24) % 24;
  return formatTime({ hours: shifted, minutes, seconds });
}

// Converts a Davis (America/Los_Angeles) wall-clock time to its UTC equivalent,
// always using the fixed standard-time (PST, UTC-8) offset regardless of the
// current date. This is deliberately NOT DST-aware: a recurring weekly
// schedule has no anchor date at write time, so there is no correct DST
// offset to pick here. Callers that evaluate against "today" (e.g. the
// notification cycle) must apply their own +1h correction during PDT.
function localToUtc(localTime) {
  return shiftHours(localTime, FIXED_OFFSET_HOURS);
}

// Inverse of localToUtc — same fixed-offset caveat applies.
function utcToLocal(utcTime) {
  return shiftHours(utcTime, -FIXED_OFFSET_HOURS);
}

// True during PDT (America/Los_Angeles daylight time) at the given instant.
function isPdt(date) {
  const tzName = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    timeZoneName: 'short',
  })
    .formatToParts(date)
    .find((part) => part.type === 'timeZoneName').value;
  return tzName === 'PDT';
}

// The real UTC instant a Schedule Occurrence departs. `departTimeUtc` was
// written assuming a fixed UTC-8 (PST) offset (see localToUtc above), so
// during PDT (UTC-7) that stored value is 1 hour later than the true
// departure instant — correct by subtracting an hour. This is the "+1 hour
// correction" concentrated at evaluation time per ADR-0004.
function occurrenceDepartureUtc(occurrenceDate, departTimeUtc) {
  const naive = new Date(`${occurrenceDate}T${departTimeUtc}Z`);
  return isPdt(naive) ? new Date(naive.getTime() - 60 * 60 * 1000) : naive;
}

// Current date/weekday as observed in Davis (America/Los_Angeles), used to
// pick the Schedule Occurrence to evaluate on each cron tick.
function davisNow(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    weekday: 'long',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .formatToParts(date)
    .reduce((acc, part) => {
      acc[part.type] = part.value;
      return acc;
    }, {});

  return {
    weekday: parts.weekday,
    occurrenceDate: `${parts.year}-${parts.month}-${parts.day}`,
  };
}

module.exports = { localToUtc, utcToLocal, occurrenceDepartureUtc, davisNow };
