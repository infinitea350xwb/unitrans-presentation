require('dotenv').config({ path: '.env.local' });

const app = require('./app');
const { startNotificationCycleJob } = require('./lib/notificationCycle');

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`API server running on http://localhost:${PORT}`);
  startNotificationCycleJob();
});
