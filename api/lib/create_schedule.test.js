jest.mock('./supabase', () => ({ from: jest.fn() }));

const supabase = require('./supabase');
const { createSchedule, repeatUntil } = require('./create_schedule');

function makeBuilder(result) {
  const builder = {
    insert: jest.fn(() => builder),
    select: jest.fn(() => Promise.resolve(result)),
  };
  return builder;
}

describe('repeatUntil', () => {
  it('adds 3 months and returns a YYYY-MM-DD date', () => {
    expect(repeatUntil(new Date('2026-07-14T12:00:00Z'))).toBe('2026-10-14');
  });

  it('rolls the year over when the 3-month window crosses it', () => {
    expect(repeatUntil(new Date('2026-11-01T00:00:00Z'))).toBe('2027-02-01');
  });
});

describe('createSchedule', () => {
  beforeEach(() => jest.clearAllMocks());

  it('inserts a Ride Schedule with a repeat_until 3 months out', async () => {
    const builder = makeBuilder({
      data: [{ id: 'sched-1', day: 'Monday', depart_time_utc: '16:00:00' }],
      error: null,
    });
    supabase.from.mockReturnValue(builder);

    const result = await createSchedule({
      userId: 'user-1',
      title: 'Go to Campus',
      originStopId: '22273',
      routeId: 'A',
      directionId: 'A_0_var0',
      notifyLeadTimeMin: 10,
      day: 'Monday',
      departTimeLocal: '08:00:00',
    });

    expect(supabase.from).toHaveBeenCalledWith('ride_schedule');
    expect(builder.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: 'user-1',
        day: 'Monday',
        depart_time_utc: '16:00:00',
        repeat_until: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      })
    );
    expect(result).toEqual({ id: 'sched-1', day: 'Monday', depart_time_utc: '16:00:00' });
  });

  it('throws when the insert fails', async () => {
    const builder = makeBuilder({ data: null, error: { message: 'boom' } });
    supabase.from.mockReturnValue(builder);

    await expect(
      createSchedule({
        userId: 'user-1',
        title: 'Go to Campus',
        originStopId: '22273',
        routeId: 'A',
        directionId: 'A_0_var0',
        notifyLeadTimeMin: 10,
        day: 'Monday',
        departTimeLocal: '08:00:00',
      })
    ).rejects.toEqual({ message: 'boom' });
  });
});
