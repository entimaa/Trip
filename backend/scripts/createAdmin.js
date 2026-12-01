// Creates the administrator account, or resets its password if it already exists.
// Nothing else in the database is changed or deleted.
//
//   npm run create-admin -- admin@example.com MyPassword123 "Site Admin"
//   (or set ADMIN_EMAIL / ADMIN_PASSWORD / ADMIN_NAME in backend/.env and run: npm run create-admin)
const bcrypt = require('bcryptjs');
const { run } = require('./_db');

const [argEmail, argPassword, ...nameParts] = process.argv.slice(2);
const email = String(argEmail || process.env.ADMIN_EMAIL || '')
  .trim()
  .toLowerCase();
const password = String(argPassword || process.env.ADMIN_PASSWORD || '');
const name = nameParts.join(' ').trim() || process.env.ADMIN_NAME || 'TripStep Admin';

if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
  console.error('Usage: npm run create-admin -- <email> <password> ["Full name"]');
  console.error('The password needs 8+ characters with at least one letter and one number.');
  process.exit(1);
}

run(async (mongoose) => {
  const users = mongoose.connection.db.collection('users');
  const hash = await bcrypt.hash(password, 10);
  const now = new Date();
  const existing = await users.findOne({ email });

  if (existing) {
    const previousRole = existing.role || 'tourist';
    await users.updateOne(
      { _id: existing._id },
      {
        $set: {
          role: 'admin',
          password: hash,
          accountStatus: 'active',
          isApproved: true,
          approvalStatus: 'approved',
          passwordChangedAt: now,
          updatedAt: now
        },
        $unset: { passwordReset: '' }
      }
    );
    console.log(`✅ ${email} is now an admin and its password was reset (it was "${previousRole}").`);
  } else {
    await users.insertOne({
      name,
      email,
      password: hash,
      role: 'admin',
      isApproved: true,
      approvalStatus: 'approved',
      accountStatus: 'active',
      createdAt: now,
      updatedAt: now
    });
    console.log(`✅ Admin account created: ${email}`);
  }
  console.log('   Log in at http://localhost:5173/login — the dashboard is at /admin');
});
