// Prints every account in the database grouped by role (read-only).
//   npm run accounts
const { run } = require('./_db');

run(async (mongoose) => {
  const users = await mongoose.connection.db
    .collection('users')
    .find({}, { projection: { name: 1, email: 1, role: 1, accountStatus: 1, approvalStatus: 1, createdAt: 1 } })
    .sort({ role: 1, createdAt: 1 })
    .toArray();

  for (const role of ['admin', 'guide', 'tourist']) {
    const list = users.filter((u) => (u.role || 'tourist') === role);
    console.log(`\n=== ${role.toUpperCase()} (${list.length}) ===`);
    if (!list.length) console.log('  (none)');
    list.forEach((u) => {
      const status = [u.accountStatus || 'active', role === 'guide' ? u.approvalStatus || 'approved' : '']
        .filter(Boolean)
        .join(', ');
      console.log(`  ${u.email.padEnd(36)} ${String(u.name || '').padEnd(22)} [${status}]`);
    });
  }
  console.log('\nPasswords are stored only as bcrypt hashes, so they cannot be shown.');
  console.log('Forgot one? Use "Forgot password" on the login page, or for the admin: npm run create-admin');
});
