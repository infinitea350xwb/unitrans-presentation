const express = require('express');
const cors = require('cors');

const app = express();

app.use(cors());
app.use(express.json());

// basic healthcheck
app.get('/health', (req, res) => res.json({ ok: true }));

// simple test endpoint for quick verification
app.get('/test', (req, res) => res.json({ message: 'Test OK' }));

// root
app.get('/', (req, res) => res.send('API running'));

// routes
const schedulesRouter = require('./routes/schedules');
const umoRoutesRouter = require('./routes/umo_routes');
const otpRouter = require('./routes/otp');

app.use('/schedules', schedulesRouter);
app.use('/umo_routes', umoRoutesRouter);
app.use('/otp', otpRouter);

module.exports = app;
