// Checks the email setup and sends one real test email.
//   npm run test-email -- someone@gmail.com
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { sendEmail, shell } = require('../utils/emailService');

const to = process.argv[2] || process.env.BREVO_SENDER_EMAIL;
const key = process.env.BREVO_API_KEY;
const sender = process.env.BREVO_SENDER_EMAIL;

(async () => {
  console.log('Email provider :', process.env.RESEND_API_KEY ? 'Resend (then Brevo)' : key ? 'Brevo' : 'NONE');
  console.log('Sender         :', sender || '(missing BREVO_SENDER_EMAIL)');
  console.log('Test recipient :', to || '(none)');
  if (!key || !sender) {
    console.log('\n❌ Add BREVO_API_KEY and BREVO_SENDER_EMAIL to backend/.env');
    process.exitCode = 1;
    return;
  }

  // 1) Is the API key valid?
  const account = await fetch('https://api.brevo.com/v3/account', { headers: { 'api-key': key, accept: 'application/json' } });
  const accountData = await account.json().catch(() => ({}));
  if (!account.ok) {
    console.log(`\n❌ Brevo rejected the API key (${account.status}): ${accountData.message || ''}`);
    console.log('   Create a new key in Brevo → SMTP & API → API Keys, and paste it in backend/.env');
    process.exitCode = 1;
    return;
  }
  const credits = (accountData.plan || []).map((p) => `${p.type}: ${p.credits ?? '?'} credits`).join(', ');
  console.log(`\n✅ API key is valid (account: ${accountData.email}${credits ? ` · ${credits}` : ''})`);

  // 2) Is the sender address verified in Brevo?
  const senders = await fetch('https://api.brevo.com/v3/senders', { headers: { 'api-key': key, accept: 'application/json' } });
  const list = (await senders.json().catch(() => ({}))).senders || [];
  const mine = list.find((s) => String(s.email).toLowerCase() === sender.toLowerCase());
  if (!mine) console.log(`❌ ${sender} is not added as a sender in Brevo (Senders, Domains & Dedicated IPs → Senders).`);
  else if (mine.active === false) console.log(`⚠️  ${sender} is added but NOT verified yet — open the confirmation email from Brevo.`);
  else console.log(`✅ Sender ${sender} is verified`);

  // 3) Send a real email.
  try {
    const result = await sendEmail({
      to,
      subject: 'TripStep test email',
      html: shell('Test email', `<h2>It works ✅</h2><p>Sent at ${new Date().toLocaleString('en-GB')}.</p>`)
    });
    console.log(`✅ Email accepted by ${result.provider} (id: ${result.data?.messageId || '—'})`);
    console.log(`   Check the inbox of ${to} — and the Spam / Promotions folders too.`);
  } catch (error) {
    console.log(`❌ Sending failed: ${error.message}`);
    process.exitCode = 1;
  }
})().catch((error) => {
  console.log(`❌ ${error.message}`);
  process.exitCode = 1;
});
