// Covers the issue #5 acceptance criteria:
//   - Watch Window computed correctly from depart_time_utc + notify_lead_time_min
//   - predictions matched by exact route+stop+direction, soonest wins when several exist
//   - exactly one Arrival Alert per (schedule_id, occurrence_date), even across many ticks
//   - alert sent via the notifier module, including route, stop, and minutes-to-arrival
//   - a transient no-prediction tick followed by a later hit still yields exactly one alert
// ...and the issue #6 acceptance criteria:
//   - zero matching predictions during the whole Watch Window triggers exactly one No-Prediction Alert
//   - an occurrence that already got an Arrival Alert never also gets a No-Prediction Alert
//   - a prediction seen at any point during the window (even if never under threshold) suppresses
//     the No-Prediction Alert — that's not a "no prediction" case
// Fakes the notifier and mockPredictions (see ADR-0005 — predictions are fetched
// per-occurrence, not from a cache; mocked here in place of a live UmoIQ call
// since buses aren't running) modules; all occurrence/dedup state is asserted
// against the real local Supabase instance.

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env.test.local') });

jest.mock('./notifier', () => ({ send: jest.fn() }));
jest.mock('./mockPredictions', () => ({ fetchMockPredictions: jest.fn() }));

const { send } = require('./notifier');
const { fetchMockPredictions } = require('./mockPredictions');
const supabase = require('./supabase');
const { runNotificationCycle, _resetForTests } = require('./notificationCycle');

const ROUTE_ID = 'A';
const STOP_ID = '100';
// Stored coarse, per ADR-0006 — stripped of UmoIQ's `_varN` loop-tail-variant
// suffix. Live predictions still arrive with the full variant id.
const DIRECTION_ID = 'A_0';
const SAME_DIRECTION_OTHER_VARIANT_ID = 'A_0_var1';
const OTHER_DIRECTION_ID = 'A_1_var0';
const OCCURRENCE_DATE = '2026-01-14'; // a Wednesday, PST (no DST correction to worry about here)
const DEPART_TIME_UTC = '16:00:00'; // -> departureUtc 2026-01-14T16:00:00Z (no PDT correction)
const LEAD_TIME_MIN = 10;
// Watch Window = departure - max(2*10, 15)min = departure - 20min, through departure.
const INSIDE_WINDOW_NOW = new Date('2026-01-14T15:50:00Z'); // 10 min before departure
const BEFORE_WINDOW_NOW = new Date('2026-01-14T15:30:00Z'); // 30 min before departure
const WINDOW_CLOSED_NOW = new Date('2026-01-14T16:00:30Z'); // 30s into the grace tick after departure

let userId;
let scheduleId;

async function insertFixture() {
  const { data: user, error: userError } = await supabase
    .from('app_user')
    .insert({ email: 'rider@example.com' })
    .select()
    .single();
  expect(userError).toBeNull();
  userId = user.id;

  const { data: schedule, error: scheduleError } = await supabase
    .from('ride_schedule')
    .insert({
      user_id: userId,
      title: 'Test commute',
      origin_stop_id: STOP_ID,
      route_id: ROUTE_ID,
      direction_id: DIRECTION_ID,
      notify_lead_time_min: LEAD_TIME_MIN,
      day: 'Wednesday',
      depart_time_utc: DEPART_TIME_UTC,
    })
    .select()
    .single();
  expect(scheduleError).toBeNull();
  scheduleId = schedule.id;
}

// Sets what the next prediction call(s) return, matching the array-of-bundles
// shape fetchMockPredictions resolves with. `predictions` null simulates no
// matching bundle for this route/stop on this tick.
function setPredictions(predictions) {
  if (predictions === null) {
    fetchMockPredictions.mockResolvedValue([]);
    return;
  }
  fetchMockPredictions.mockResolvedValue([
    { route: { id: ROUTE_ID }, stop: { id: STOP_ID }, values: predictions },
  ]);
}

async function cleanup() {
  await supabase.from('notification_log').delete().eq('schedule_id', scheduleId);
  await supabase.from('ride_schedule').delete().eq('id', scheduleId);
  await supabase.from('app_user').delete().eq('id', userId);
}

beforeEach(async () => {
  jest.clearAllMocks();
  _resetForTests();
  await insertFixture();
});

afterEach(async () => {
  await cleanup();
});

describe('runNotificationCycle', () => {
  it('sends an Arrival Alert with route, stop, and minutes when inside the Watch Window and under threshold', async () => {
    setPredictions([
      { minutes: 25, direction: { id: OTHER_DIRECTION_ID } },
      { minutes: 12, direction: { id: DIRECTION_ID } },
      { minutes: 8, direction: { id: DIRECTION_ID } }, // soonest matching-direction prediction
    ]);

    await runNotificationCycle(INSIDE_WINDOW_NOW);

    expect(send).toHaveBeenCalledTimes(1);
    const sentMessage = send.mock.calls[0][0];
    expect(sentMessage.channel).toBe('email');
    expect(sentMessage.to).toBe('rider@example.com');
    expect(sentMessage.subject).toContain(ROUTE_ID);
    expect(sentMessage.body).toContain(ROUTE_ID);
    expect(sentMessage.body).toContain(STOP_ID);
    expect(sentMessage.body).toContain('8');

    const { data: logRows } = await supabase
      .from('notification_log')
      .select('*')
      .eq('schedule_id', scheduleId)
      .eq('occurrence_date', OCCURRENCE_DATE);
    expect(logRows).toHaveLength(1);
    expect(logRows[0].alert_type).toBe('arrival');
  });

  // OTHER_DIRECTION_ID ('A_1_var0') carries a variant suffix, so this also
  // confirms coarsening (ADR-0006) doesn't loosen matching across major
  // directions — only same-major-direction variants should match.
  it('ignores predictions for a non-matching direction', async () => {
    setPredictions([{ minutes: 5, direction: { id: OTHER_DIRECTION_ID } }]);

    await runNotificationCycle(INSIDE_WINDOW_NOW);

    expect(send).not.toHaveBeenCalled();
  });

  it('matches a live prediction for a different loop-tail variant of the same coarse direction (ADR-0006)', async () => {
    setPredictions([{ minutes: 8, direction: { id: SAME_DIRECTION_OTHER_VARIANT_ID } }]);

    await runNotificationCycle(INSIDE_WINDOW_NOW);

    expect(send).toHaveBeenCalledTimes(1);
  });

  it('does not send outside the Watch Window', async () => {
    setPredictions([{ minutes: 8, direction: { id: DIRECTION_ID } }]);

    await runNotificationCycle(BEFORE_WINDOW_NOW);

    expect(send).not.toHaveBeenCalled();
  });

  it('sends exactly one alert across many consecutive ticks while under threshold', async () => {
    setPredictions([{ minutes: 8, direction: { id: DIRECTION_ID } }]);

    await runNotificationCycle(INSIDE_WINDOW_NOW);
    await runNotificationCycle(new Date(INSIDE_WINDOW_NOW.getTime() + 60_000));
    await runNotificationCycle(new Date(INSIDE_WINDOW_NOW.getTime() + 120_000));

    expect(send).toHaveBeenCalledTimes(1);
  });

  it('results in exactly one alert when a transient no-prediction tick is followed by a later hit', async () => {
    setPredictions(null); // no matching prediction yet

    await runNotificationCycle(INSIDE_WINDOW_NOW); // tick 1: miss, no send
    expect(send).not.toHaveBeenCalled();

    setPredictions([{ minutes: 8, direction: { id: DIRECTION_ID } }]);
    await runNotificationCycle(new Date(INSIDE_WINDOW_NOW.getTime() + 60_000)); // tick 2: hit, sends
    await runNotificationCycle(new Date(INSIDE_WINDOW_NOW.getTime() + 120_000)); // tick 3: already logged

    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe('runNotificationCycle — No-Prediction Alert', () => {
  it('sends exactly one No-Prediction Alert when the window closes with zero matching predictions ever seen', async () => {
    setPredictions(null);

    await runNotificationCycle(INSIDE_WINDOW_NOW); // mid-window: miss, no alert yet
    expect(send).not.toHaveBeenCalled();

    await runNotificationCycle(WINDOW_CLOSED_NOW); // window closes: never saw a match

    expect(send).toHaveBeenCalledTimes(1);
    const sentMessage = send.mock.calls[0][0];
    expect(sentMessage.body).toContain(ROUTE_ID);
    expect(sentMessage.body).toContain(STOP_ID);

    const { data: logRows } = await supabase
      .from('notification_log')
      .select('*')
      .eq('schedule_id', scheduleId)
      .eq('occurrence_date', OCCURRENCE_DATE);
    expect(logRows).toHaveLength(1);
    expect(logRows[0].alert_type).toBe('no_prediction');
  });

  it('does not send a No-Prediction Alert if a matching prediction was ever seen, even if never under threshold', async () => {
    setPredictions([{ minutes: 30, direction: { id: DIRECTION_ID } }]); // matches, but never under the 10-min threshold

    await runNotificationCycle(INSIDE_WINDOW_NOW); // match seen, no arrival alert (above threshold)
    expect(send).not.toHaveBeenCalled();

    setPredictions(null); // bus data disappears before the window closes
    await runNotificationCycle(WINDOW_CLOSED_NOW);

    expect(send).not.toHaveBeenCalled();
    const { data: logRows } = await supabase
      .from('notification_log')
      .select('*')
      .eq('schedule_id', scheduleId)
      .eq('occurrence_date', OCCURRENCE_DATE);
    expect(logRows).toHaveLength(0);
  });

  it('never sends a No-Prediction Alert for an occurrence that already got an Arrival Alert', async () => {
    setPredictions([{ minutes: 8, direction: { id: DIRECTION_ID } }]);

    await runNotificationCycle(INSIDE_WINDOW_NOW); // arrival alert fires
    setPredictions(null);
    await runNotificationCycle(WINDOW_CLOSED_NOW); // window closes afterward

    expect(send).toHaveBeenCalledTimes(1);
    const { data: logRows } = await supabase
      .from('notification_log')
      .select('*')
      .eq('schedule_id', scheduleId)
      .eq('occurrence_date', OCCURRENCE_DATE);
    expect(logRows).toHaveLength(1);
    expect(logRows[0].alert_type).toBe('arrival');
  });
});

describe('runNotificationCycle — repeat_until (3-month repeat window)', () => {
  it('does not evaluate an occurrence past its repeat_until date', async () => {
    await supabase
      .from('ride_schedule')
      .update({ repeat_until: '2026-01-01' }) // before OCCURRENCE_DATE (2026-01-14)
      .eq('id', scheduleId);
    setPredictions([{ minutes: 8, direction: { id: DIRECTION_ID } }]);

    await runNotificationCycle(INSIDE_WINDOW_NOW);

    expect(send).not.toHaveBeenCalled();
  });
});
