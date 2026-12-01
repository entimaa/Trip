const mongoose = require('mongoose');
require('dotenv').config();

async function run() {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is missing');
  await mongoose.connect(process.env.MONGO_URI);
  const collection = mongoose.connection.collection('bookings');

  const duplicateLocks = await collection
    .aggregate([
      { $match: { dateLocked: true } },
      { $group: { _id: { tour: '$tour', startDate: '$startDate' }, count: { $sum: 1 }, ids: { $push: '$_id' } } },
      { $match: { count: { $gt: 1 } } },
      { $limit: 10 }
    ])
    .toArray();

  if (duplicateLocks.length) {
    throw new Error(
      `Cannot create the exclusive departure index because ${duplicateLocks.length} locked departure(s) contain duplicates. Resolve those bookings first.`
    );
  }

  const indexes = await collection.indexes();
  const obsoleteNames = indexes
    .filter(
      (index) =>
        index.name !== '_id_' &&
        (index.name === 'unique_locked_departure' ||
          (index.unique && Object.keys(index.key || {}).join(',') === 'tour,startDate,dateLocked'))
    )
    .map((index) => index.name);

  for (const name of obsoleteNames) {
    console.log(`Refreshing booking index: ${name}`);
    await collection.dropIndex(name);
  }

  await collection.createIndex({ tour: 1, startDate: 1, dateLocked: 1 }, { name: 'tour_startDate_dateLocked' });
  await collection.createIndex(
    { tour: 1, startDate: 1 },
    { unique: true, partialFilterExpression: { dateLocked: true }, name: 'unique_locked_departure' }
  );
  await collection.createIndex({ status: 1, dateLocked: 1, paymentExpiresAt: 1 }, { name: 'payment_expiry_lookup' });

  console.log('Exclusive departure and payment-expiry indexes are ready.');
  await mongoose.disconnect();
}

run().catch(async (error) => {
  console.error(error.message || error);
  try {
    await mongoose.disconnect();
  } catch {}
  process.exit(1);
});
