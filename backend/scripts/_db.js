// Shared connection helper for the maintenance scripts (never deletes data).
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const dns = require('dns');
const mongoose = require('mongoose');

async function connect() {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is missing in backend/.env');
  try {
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 15000 });
  } catch (error) {
    // Some home/school networks cannot resolve MongoDB Atlas "SRV" records; retry with public DNS.
    if (!/querySrv|ENOTFOUND|ECONNREFUSED/i.test(error.message)) throw error;
    dns.setServers(['8.8.8.8', '1.1.1.1']);
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 15000 });
  }
  return mongoose;
}

async function run(main) {
  try {
    await connect();
    await main(mongoose);
  } catch (error) {
    console.error(`\n❌ ${error.message}`);
    if (/querySrv|ENOTFOUND|timed out|Server selection/i.test(error.message))
      console.error('   Check that the MongoDB Atlas cluster is not "Paused" and that your IP is allowed.');
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect().catch(() => {});
  }
}

module.exports = { connect, run };
