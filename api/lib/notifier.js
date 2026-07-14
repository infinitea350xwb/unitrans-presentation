const { SESClient, SendEmailCommand } = require('@aws-sdk/client-ses');

// Single send interface wrapping SES (email) and, later, SNS (SMS) — the
// only new external-I/O seam the notification feature introduces (see
// issue #4). Callers depend on `send`, not on SES/SNS directly, so later
// slices (Arrival Alert, No-Prediction Alert) and their tests only ever
// fake this module.
const sesClient = new SESClient({ region: process.env.AWS_REGION });

async function sendEmail({ to, subject, body }) {
  await sesClient.send(new SendEmailCommand({
    Source: process.env.SES_FROM_EMAIL,
    Destination: { ToAddresses: [to] },
    Message: {
      Subject: { Data: subject },
      Body: { Text: { Data: body } },
    },
  }));
}

async function send({ channel, to, subject, body }) {
  if (channel === 'email') {
    return sendEmail({ to, subject, body });
  }
  throw new Error(`notifier: channel "${channel}" is not implemented yet`);
}

module.exports = { send };
