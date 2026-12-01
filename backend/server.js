require('dotenv').config();
const mongoose = require('mongoose');
const app = require('./app');
const { releaseExpiredPaymentLocks } = require('./utils/paymentExpiryService');

const port = Number(process.env.PORT) || 5000;
const isProduction = process.env.NODE_ENV === 'production';

function checkEnvironment() {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is missing in backend/.env');
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is missing in backend/.env');
  if (process.env.JWT_SECRET.length < 32) {
    const message = 'JWT_SECRET is shorter than 32 characters. Generate a strong one with: npm run gen:secret';
    if (isProduction) throw new Error(message);
    console.warn(`⚠️  ${message}`);
  }
  if (!process.env.RESEND_API_KEY && !process.env.BREVO_API_KEY) {
    console.warn(
      '⚠️  No email provider configured. Password-reset codes will be printed in this console (and shown on screen in development).'
    );
  }
}

async function start() {
  checkEnvironment();
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  await releaseExpiredPaymentLocks().catch((error) =>
    console.error('Initial payment expiry check failed:', error.message)
  );
  const expiryTimer = setInterval(() => {
    if (mongoose.connection.readyState === 1) {
      releaseExpiredPaymentLocks().catch((error) => console.error('Payment expiry check failed:', error.message));
    }
  }, 60 * 1000);
  expiryTimer.unref?.();
  app.listen(port, () => console.log(`TripStep API running on http://localhost:${port}`));
}

start().catch((error) => {
  console.error('Server startup failed:', error.message);
  process.exit(1);
});
