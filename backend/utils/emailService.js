function escapeHtml(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function money(amount, currency = 'USD') {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(Number(amount || 0));
}

function normalizeRecipient(to) {
  if (typeof to === 'string') return { email: to, name: '' };
  return { email: to?.email || '', name: to?.name || '' };
}

async function sendViaResend({ recipients, subject, html }) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: process.env.RESEND_FROM_EMAIL || 'TripStep <onboarding@resend.dev>',
      to: recipients.map((item) => item.email),
      subject,
      html
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || `Resend email failed (${response.status})`);
  return { provider: 'resend', data };
}

async function sendViaBrevo({ recipients, subject, html }) {
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'api-key': process.env.BREVO_API_KEY,
      'content-type': 'application/json'
    },
    body: JSON.stringify({
      sender: {
        name: process.env.BREVO_SENDER_NAME || 'TripStep',
        email: process.env.BREVO_SENDER_EMAIL
      },
      to: recipients.map((item) => ({ email: item.email, name: item.name || item.email })),
      subject,
      htmlContent: html
    })
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`Brevo email failed (${response.status}): ${text}`);
  let data = {};
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  return { provider: 'brevo', data };
}

async function sendEmail({ to, subject, html }) {
  const recipients = (Array.isArray(to) ? to : [to]).map(normalizeRecipient).filter((item) => item.email);
  if (!recipients.length) return { skipped: true, reason: 'No recipient email' };
  if (process.env.NODE_ENV === 'test') return { skipped: true, reason: 'Test environment' };

  if (process.env.RESEND_API_KEY) {
    try {
      return await sendViaResend({ recipients, subject, html });
    } catch (error) {
      if (!(process.env.BREVO_API_KEY && process.env.BREVO_SENDER_EMAIL)) throw error;
      console.error('Resend email failed, trying Brevo fallback:', error.message);
    }
  }

  if (process.env.BREVO_API_KEY && process.env.BREVO_SENDER_EMAIL) {
    return sendViaBrevo({ recipients, subject, html });
  }

  console.log('Email skipped: configure RESEND_API_KEY or BREVO_API_KEY + BREVO_SENDER_EMAIL');
  return { skipped: true, reason: 'No email provider configured' };
}

function shell(title, content) {
  return `<!doctype html><html><body style="margin:0;background:#f4efe5;font-family:Arial,sans-serif;color:#111827">
  <div style="max-width:680px;margin:28px auto;background:#fff;border-radius:20px;overflow:hidden;box-shadow:0 14px 45px #0002">
    <div style="background:#101827;padding:26px 30px;color:#fff"><h1 style="margin:0;color:#f3c84b">TripStep</h1><p style="margin:8px 0 0">${title}</p></div>
    <div style="padding:30px">${content}</div>
    <div style="padding:18px 30px;background:#f8fafc;color:#64748b;font-size:12px">This email was sent automatically by TripStep.</div>
  </div></body></html>`;
}

function invoiceTable(booking, tour, guide) {
  return `<table style="width:100%;border-collapse:collapse;margin:18px 0"><tbody>
    ${booking.invoiceNumber ? `<tr><td style="padding:10px;border-bottom:1px solid #eee"><b>Invoice</b></td><td>${escapeHtml(booking.invoiceNumber)}</td></tr>` : ''}
    <tr><td style="padding:10px;border-bottom:1px solid #eee"><b>Ticket</b></td><td>${escapeHtml(booking.ticketNumber)}</td></tr>
    <tr><td style="padding:10px;border-bottom:1px solid #eee"><b>Tour</b></td><td>${escapeHtml(tour.title)}</td></tr>
    <tr><td style="padding:10px;border-bottom:1px solid #eee"><b>Guide</b></td><td>${escapeHtml(guide?.name || 'Assigned guide')}</td></tr>
    <tr><td style="padding:10px;border-bottom:1px solid #eee"><b>Travelers</b></td><td>${escapeHtml(booking.travelers)}</td></tr>
    <tr><td style="padding:12px;background:#fff7d6"><b>Total</b></td><td style="background:#fff7d6"><b>${money(booking.totalPrice, booking.currency || 'USD')}</b></td></tr>
  </tbody></table>`;
}

async function sendWelcomeEmail(user) {
  const roleText =
    user.role === 'guide'
      ? 'Your guide profile was created and is waiting for administrator approval.'
      : 'Your tourist account is ready. You can now explore and book tours.';
  return sendEmail({
    to: user,
    subject: 'Welcome to TripStep',
    html: shell(
      'Welcome to TripStep',
      `<h2>Hello ${escapeHtml(user.name)},</h2><p>Your account was created successfully.</p><p>${roleText}</p><p style="background:#fff7d6;padding:14px;border-radius:12px">Account email: <b>${escapeHtml(user.email)}</b></p>`
    )
  });
}

async function sendResetCodeEmail(email, name, code, minutes = 10) {
  const resetLink = `${(process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim()}/reset-password?email=${encodeURIComponent(email)}`;
  return sendEmail({
    to: { email, name },
    subject: `${code} is your TripStep password reset code`,
    html: shell(
      'Password reset',
      `<h2>Hello ${escapeHtml(name)},</h2>
      <p>We received a request to reset the password of your TripStep account.</p>
      <p>Enter this code on the reset page:</p>
      <div style="font-size:34px;letter-spacing:8px;font-weight:800;color:#c89721;margin:24px 0">${escapeHtml(code)}</div>
      <p>The code expires in <b>${minutes} minutes</b> and can be used only once. After 5 wrong attempts it is cancelled automatically.</p>
      <p><a href="${escapeHtml(resetLink)}" style="display:inline-block;background:#101827;color:#f3c84b;padding:12px 20px;border-radius:12px;text-decoration:none;font-weight:700">Open the reset page</a></p>
      <p style="color:#64748b">If you did not request this, you can safely ignore this email — your password will not change.</p>`
    )
  });
}

async function sendPasswordChangedEmail(user) {
  return sendEmail({
    to: user,
    subject: 'Your TripStep password was changed',
    html: shell(
      'Security notice',
      `<h2>Hello ${escapeHtml(user.name)},</h2>
      <p>The password of your TripStep account was changed on <b>${escapeHtml(new Date().toUTCString())}</b>.</p>
      <p>For your security, every device that was signed in has been signed out.</p>
      <p style="background:#fff7d6;padding:14px;border-radius:12px">If this was not you, use “Forgot password” immediately and contact TripStep support.</p>`
    )
  });
}

async function sendBookingEmails({ booking, tour, tourist, guide }) {
  const dates = `${new Date(booking.startDate).toLocaleDateString('en-GB')} – ${new Date(booking.endDate).toLocaleDateString('en-GB')}`;
  const touristHtml = shell(
    'Booking confirmation',
    `<h2>Hello ${escapeHtml(tourist.name)},</h2><p>Your booking is confirmed.</p>${invoiceTable(booking, tour, guide)}<p><b>Date:</b> ${escapeHtml(dates)}<br><b>Time:</b> ${escapeHtml(booking.startTime)}<br><b>Meeting point:</b> ${escapeHtml(booking.meetingPoint)}</p>`
  );
  const guideHtml = shell(
    'Booking paid and confirmed',
    `<h2>Hello ${escapeHtml(guide.name)},</h2><p>${escapeHtml(tourist.name)} completed payment for <b>${escapeHtml(tour.title)}</b>.</p>${invoiceTable(booking, tour, guide)}<p><b>Date:</b> ${escapeHtml(dates)}<br><b>Time:</b> ${escapeHtml(booking.startTime)}</p>`
  );
  return Promise.allSettled([
    sendEmail({ to: tourist, subject: `Booking confirmed – ${escapeHtml(booking.ticketNumber)}`, html: touristHtml }),
    sendEmail({ to: guide, subject: `Booking paid – ${escapeHtml(booking.ticketNumber)}`, html: guideHtml })
  ]);
}

module.exports = {
  sendEmail,
  sendWelcomeEmail,
  sendResetCodeEmail,
  sendPasswordChangedEmail,
  sendBookingEmails,
  money,
  invoiceTable,
  shell,
  escapeHtml
};

module.exports.sendGuideReviewEmail = async function sendGuideReviewEmail(guide, approved) {
  return sendEmail({
    to: guide,
    subject: approved ? 'Your TripStep guide profile is approved' : 'Your TripStep guide profile needs changes',
    html: shell(
      approved ? 'Guide profile approved' : 'Guide profile review',
      approved
        ? `<h2>Hello ${escapeHtml(guide.name)},</h2><p>Your guide profile was approved. You can now publish tours and receive booking requests.</p>`
        : `<h2>Hello ${escapeHtml(guide.name)},</h2><p>An administrator did not approve your guide profile yet. Please update your details and contact support if needed.</p>`
    )
  });
};
