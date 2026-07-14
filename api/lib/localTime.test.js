const { localToUtc, utcToLocal, occurrenceDepartureUtc, davisNow } = require('./localTime');

describe('localToUtc', () => {
  it('adds the fixed 8-hour offset', () => {
    expect(localToUtc('08:00:00')).toBe('16:00:00');
  });

  it('wraps past midnight', () => {
    expect(localToUtc('20:00:00')).toBe('04:00:00');
  });

  it('accepts HH:MM input without seconds', () => {
    expect(localToUtc('08:00')).toBe('16:00:00');
  });

  it('produces the same result regardless of the current date (PST case)', () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-01-15T12:00:00Z')); // winter, PST in effect
    const winterResult = localToUtc('08:00:00');
    jest.useRealTimers();
    expect(winterResult).toBe('16:00:00');
  });

  it('produces the same result regardless of the current date (PDT case)', () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-07-15T12:00:00Z')); // summer, PDT in effect
    const summerResult = localToUtc('08:00:00');
    jest.useRealTimers();
    expect(summerResult).toBe('16:00:00');
  });
});

describe('utcToLocal', () => {
  it('subtracts the fixed 8-hour offset', () => {
    expect(utcToLocal('16:00:00')).toBe('08:00:00');
  });

  it('wraps before midnight', () => {
    expect(utcToLocal('04:00:00')).toBe('20:00:00');
  });

  it('is the inverse of localToUtc', () => {
    expect(utcToLocal(localToUtc('13:37:00'))).toBe('13:37:00');
  });
});

describe('occurrenceDepartureUtc', () => {
  it('applies no correction during PST (depart_time_utc is already correct)', () => {
    const departureUtc = occurrenceDepartureUtc('2026-01-15', '16:00:00');
    expect(departureUtc.toISOString()).toBe('2026-01-15T16:00:00.000Z');
  });

  it('subtracts 1 hour during PDT (depart_time_utc assumed a fixed PST offset)', () => {
    const departureUtc = occurrenceDepartureUtc('2026-07-15', '16:00:00');
    expect(departureUtc.toISOString()).toBe('2026-07-15T15:00:00.000Z');
  });
});

describe('davisNow', () => {
  it('returns the Davis-local weekday and date', () => {
    expect(davisNow(new Date('2026-07-15T12:00:00Z'))).toEqual({
      weekday: 'Wednesday',
      occurrenceDate: '2026-07-15',
    });
  });

  it('reflects the Davis-local date even when it differs from the UTC calendar date', () => {
    // 06:00 UTC on 2026-07-15 is still 2026-07-14 in Davis (PDT, UTC-7)
    expect(davisNow(new Date('2026-07-15T06:00:00Z'))).toEqual({
      weekday: 'Tuesday',
      occurrenceDate: '2026-07-14',
    });
  });
});
