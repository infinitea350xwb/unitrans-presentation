jest.mock('../lib/supabase', () => ({
  auth: { getUser: jest.fn() },
  from: jest.fn(),
}));

const request = require('supertest');
const supabase = require('../lib/supabase');
const app = require('../app');

function makeBuilder(result) {
  const builder = {
    select: jest.fn(() => builder),
    eq: jest.fn(() => builder),
    insert: jest.fn(() => builder),
    update: jest.fn(() => builder),
    delete: jest.fn(() => builder),
    upsert: jest.fn(() => builder),
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
  };
  return builder;
}

const AUTH_HEADER = { Authorization: 'Bearer faketoken' };

beforeEach(() => {
  jest.clearAllMocks();
  supabase.auth.getUser.mockResolvedValue({
    data: { user: { id: 'user-1' } },
    error: null,
  });
});

describe('auth guard', () => {
  it('rejects requests with no bearer token', async () => {
    const res = await request(app).get('/schedules');
    expect(res.status).toBe(401);
  });
});

describe('GET /schedules', () => {
  it('converts depart_time_utc to depart_time_local for each schedule', async () => {
    const builder = makeBuilder({
      data: [{ id: 'sched-1', day: 'Monday', depart_time_utc: '16:00:00' }],
      error: null,
    });
    supabase.from.mockReturnValue(builder);

    const res = await request(app).get('/schedules').set(AUTH_HEADER);

    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      { id: 'sched-1', day: 'Monday', depart_time_local: '08:00:00' },
    ]);
  });

  it('leaves depart_time_local null for a schedule with no day/time set', async () => {
    const builder = makeBuilder({
      data: [{ id: 'sched-2', day: null, depart_time_utc: null }],
      error: null,
    });
    supabase.from.mockReturnValue(builder);

    const res = await request(app).get('/schedules').set(AUTH_HEADER);

    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      { id: 'sched-2', day: null, depart_time_local: null },
    ]);
  });
});

describe('POST /schedules', () => {
  it('inserts a single day + converted depart_time_utc', async () => {
    const builder = makeBuilder({
      data: [{ id: 'sched-1', day: 'Monday', depart_time_utc: '16:00:00' }],
      error: null,
    });
    supabase.from.mockReturnValue(builder);

    const res = await request(app)
      .post('/schedules')
      .set(AUTH_HEADER)
      .send({
        title: 'Go to Campus',
        origin_stop_id: '22273',
        route_id: 'A',
        direction_id: 'A_0_var0',
        notify_lead_time_min: 10,
        day: 'Monday',
        depart_time_local: '08:00:00',
      });

    expect(res.status).toBe(200);
    expect(builder.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: 'user-1',
        day: 'Monday',
        depart_time_utc: '16:00:00',
      })
    );
    expect(res.body).toEqual({ id: 'sched-1', day: 'Monday', depart_time_local: '08:00:00' });
  });

  it('rejects a missing day without touching the database', async () => {
    const res = await request(app)
      .post('/schedules')
      .set(AUTH_HEADER)
      .send({
        title: 'Go to Campus',
        origin_stop_id: '22273',
        route_id: 'A',
        direction_id: 'A_0_var0',
        notify_lead_time_min: 10,
        depart_time_local: '08:00:00',
      });

    expect(res.status).toBe(400);
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it('rejects an invalid day without touching the database', async () => {
    const res = await request(app)
      .post('/schedules')
      .set(AUTH_HEADER)
      .send({
        title: 'Go to Campus',
        origin_stop_id: '22273',
        route_id: 'A',
        direction_id: 'A_0_var0',
        notify_lead_time_min: 10,
        day: 'Someday',
        depart_time_local: '08:00:00',
      });

    expect(res.status).toBe(400);
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it('rejects a missing depart_time_local without touching the database', async () => {
    const res = await request(app)
      .post('/schedules')
      .set(AUTH_HEADER)
      .send({
        title: 'Go to Campus',
        origin_stop_id: '22273',
        route_id: 'A',
        direction_id: 'A_0_var0',
        notify_lead_time_min: 10,
        day: 'Monday',
      });

    expect(res.status).toBe(400);
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it('rejects a malformed depart_time_local without touching the database', async () => {
    const res = await request(app)
      .post('/schedules')
      .set(AUTH_HEADER)
      .send({
        title: 'Go to Campus',
        origin_stop_id: '22273',
        route_id: 'A',
        direction_id: 'A_0_var0',
        notify_lead_time_min: 10,
        day: 'Monday',
        depart_time_local: 'not-a-time',
      });

    expect(res.status).toBe(400);
    expect(supabase.from).not.toHaveBeenCalled();
  });
});

describe('PUT /schedules/:id', () => {
  it('updates the day and converted depart_time_utc', async () => {
    const builder = makeBuilder({
      data: [{ id: 'sched-1', day: 'Tuesday', depart_time_utc: '01:30:00' }],
      error: null,
    });
    supabase.from.mockReturnValue(builder);

    const res = await request(app)
      .put('/schedules/sched-1')
      .set(AUTH_HEADER)
      .send({
        title: 'Go to Campus',
        origin_stop_id: '22273',
        route_id: 'A',
        direction_id: 'A_0_var0',
        notify_lead_time_min: 10,
        day: 'Tuesday',
        depart_time_local: '17:30:00',
      });

    expect(res.status).toBe(200);
    expect(builder.update).toHaveBeenCalledWith(
      expect.objectContaining({ day: 'Tuesday', depart_time_utc: '01:30:00' })
    );
    expect(res.body).toEqual({ id: 'sched-1', day: 'Tuesday', depart_time_local: '17:30:00' });
  });

  it('rejects an invalid day without touching the database', async () => {
    const res = await request(app)
      .put('/schedules/sched-1')
      .set(AUTH_HEADER)
      .send({
        title: 'Go to Campus',
        origin_stop_id: '22273',
        route_id: 'A',
        direction_id: 'A_0_var0',
        notify_lead_time_min: 10,
        day: 'Someday',
        depart_time_local: '17:30:00',
      });

    expect(res.status).toBe(400);
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it('rejects a malformed depart_time_local without touching the database', async () => {
    const res = await request(app)
      .put('/schedules/sched-1')
      .set(AUTH_HEADER)
      .send({
        title: 'Go to Campus',
        origin_stop_id: '22273',
        route_id: 'A',
        direction_id: 'A_0_var0',
        notify_lead_time_min: 10,
        day: 'Monday',
        depart_time_local: '25:99',
      });

    expect(res.status).toBe(400);
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it('returns 404 when the schedule does not exist or is not owned by the user', async () => {
    const builder = makeBuilder({ data: [], error: null });
    supabase.from.mockReturnValue(builder);

    const res = await request(app)
      .put('/schedules/sched-1')
      .set(AUTH_HEADER)
      .send({
        title: 'Go to Campus',
        origin_stop_id: '22273',
        route_id: 'A',
        direction_id: 'A_0_var0',
        notify_lead_time_min: 10,
        day: 'Monday',
        depart_time_local: '08:00:00',
      });

    expect(res.status).toBe(404);
  });
});

describe('DELETE /schedules/:id', () => {
  it('deletes the schedule', async () => {
    const builder = makeBuilder({ data: null, error: null });
    supabase.from.mockReturnValue(builder);

    const res = await request(app).delete('/schedules/sched-1').set(AUTH_HEADER);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: 'Deleted' });
  });
});
