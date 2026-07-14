const express = require('express');
const supabase = require('../lib/supabase');
const { localToUtc, utcToLocal } = require('../lib/localTime');
const { createSchedule } = require('../lib/create_schedule');

const router = express.Router();

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
const VALID_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function isValidTimeString(value) {
  return typeof value === 'string' && TIME_PATTERN.test(value);
}

function isValidDay(value) {
  return VALID_DAYS.includes(value);
}

function toClientTime(row) {
  if (!row) return row;
  const { depart_time_utc, ...rest } = row;
  return { ...rest, depart_time_local: depart_time_utc ? utcToLocal(depart_time_utc) : null };
}

// Middleware to verify user
const verifyUser = async (req, res, next) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'No token provided' });

  const { data: { user }, error } = await supabase.auth.getUser(token);
  if (error || !user) return res.status(401).json({ error: 'Invalid token' });

  req.user = user;  // Attach user to request
  next();
};

// Apply auth to all routes except seed (for testing)
router.use((req, res, next) => {
  if (req.path === '/seed' && req.method === 'POST') {
    return next();  // Skip auth for seed
  }
  verifyUser(req, res, next);
});

// CRUD for ride_schedule (one day + one depart time per schedule)

// GET /schedules - get all schedules for the user
router.get('/', async (req, res) => {
  const { data, error } = await supabase
    .from('ride_schedule')
    .select('*')
    .eq('user_id', req.user.id);

  if (error) return res.status(500).json({ error: error.message });
  res.json(data.map(toClientTime));
});

// POST /schedules - create a new schedule
router.post('/', async (req, res) => {
  const {
    title,
    origin_stop_id,
    route_id,
    direction_id,
    notify_lead_time_min,
    day,
    depart_time_local
  } = req.body;

  if (!isValidDay(day)) {
    return res.status(400).json({ error: `day must be one of ${VALID_DAYS.join(', ')}` });
  }

  if (!isValidTimeString(depart_time_local)) {
    return res.status(400).json({ error: 'depart_time_local must be a valid HH:MM or HH:MM:SS time' });
  }

  try {
    const schedule = await createSchedule({
      userId: req.user.id,
      title,
      originStopId: origin_stop_id,
      routeId: route_id,
      directionId: direction_id,
      notifyLeadTimeMin: notify_lead_time_min,
      day,
      departTimeLocal: depart_time_local,
    });
    res.json(toClientTime(schedule));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /schedules/:id - get specific schedule
router.get('/:id', async (req, res) => {
  const { id } = req.params;

  const { data, error } = await supabase
    .from('ride_schedule')
    .select('*')
    .eq('id', id)
    .eq('user_id', req.user.id);

  if (error) return res.status(500).json({ error: error.message });
  if (!data.length) return res.status(404).json({ error: 'Not found' });
  res.json(toClientTime(data[0]));
});

// PUT /schedules/:id - update schedule
router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const {
    title,
    origin_stop_id,
    route_id,
    direction_id,
    notify_lead_time_min,
    day,
    depart_time_local
  } = req.body;

  if (!isValidDay(day)) {
    return res.status(400).json({ error: `day must be one of ${VALID_DAYS.join(', ')}` });
  }

  if (!isValidTimeString(depart_time_local)) {
    return res.status(400).json({ error: 'depart_time_local must be a valid HH:MM or HH:MM:SS time' });
  }

  const { data, error } = await supabase
    .from('ride_schedule')
    .update({
      title,
      origin_stop_id,
      route_id,
      direction_id,
      notify_lead_time_min,
      day,
      depart_time_utc: localToUtc(depart_time_local)
    })
    .eq('id', id)
    .eq('user_id', req.user.id)
    .select();

  if (error) return res.status(500).json({ error: error.message });
  if (!data.length) return res.status(404).json({ error: 'Not found' });
  res.json(toClientTime(data[0]));
});

// DELETE /schedules/:id - delete schedule
router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  const { error } = await supabase
    .from('ride_schedule')
    .delete()
    .eq('id', id)
    .eq('user_id', req.user.id);

  if (error) return res.status(500).json({ error: error.message });
  res.json({ message: 'Deleted' });
});

// Seed endpoint to insert example data
router.post('/seed', async (req, res) => {
  const hardcodedUserId = '3f8c0c1e-1b4a-4c1a-9e6f-001111111111'; // For seed only

  // Ensure user exists in app_user
  await supabase.from('app_user').upsert({
    id: hardcodedUserId,
    email: 'test@example.com'
  });

  const rideData = {
    user_id: hardcodedUserId,
    title: 'Go to Campus',
    origin_stop_id: '22273',
    route_id: 'A',
    direction_id: 'A_0',
    notify_lead_time_min: 10,
    day: 'Monday',
    depart_time_utc: localToUtc('08:00:00')
  };

  const { data: ride, error: rideError } = await supabase
    .from('ride_schedule')
    .insert(rideData)
    .select();

  if (rideError) return res.status(500).json({ error: rideError.message });

  res.json(toClientTime(ride[0]));
});

module.exports = router;
