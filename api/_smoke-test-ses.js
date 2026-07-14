require('dotenv').config({ path: '.env.local' });
const { SESClient, SendEmailCommand } = require('@aws-sdk/client-ses');

const client = new SESClient({ region: process.env.AWS_REGION });

const FROM = 'infinite77x@gmail.com';
const TO = 'infinitea350xwb@gmail.com';

async function main() {
  const command = new SendEmailCommand({
    Source: FROM,
    Destination: { ToAddresses: [TO] },
    Message: {
      Subject: { Data: 'Unitrans SES smoke test' },
      Body: { Text: { Data: 'If you got this, SES credentials + region are wired up correctly.' } },
    },
  });

  const result = await client.send(command);
  console.log('Sent. MessageId:', result.MessageId);
}

main().catch((err) => {
  console.error('Send failed:', err);
  process.exit(1);
});
