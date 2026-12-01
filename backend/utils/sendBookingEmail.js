const { sendEmail, shell } = require('./emailService');

function escapeHtml(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function formatDate(value) {
  return new Date(value).toLocaleDateString('en-GB');
}

module.exports = async function sendBookingEmail({ booking, tourist, tour, guide }) {
  const start = formatDate(booking.startDate);
  const end = formatDate(booking.endDate);
  const html = shell(
    'Booking confirmed',
    `
    <h2>Your booking is confirmed ✈️</h2>
    <p>Hello <b>${escapeHtml(tourist.name)}</b>,</p>
    <p>Your payment was completed successfully and your TripStep booking is now confirmed.</p>
    <div style="margin:22px 0;background:#f8fafc;border:1px solid #e6edf3;border-radius:16px;padding:20px">
      <h3 style="margin-top:0;color:#0d5d83">${escapeHtml(tour.title)}</h3>
      <p><b>Ticket:</b> ${escapeHtml(booking.ticketNumber)}</p>
      <p><b>City:</b> ${escapeHtml(tour.city)}</p>
      <p><b>From:</b> ${escapeHtml(start)}</p>
      <p><b>To:</b> ${escapeHtml(end)}</p>
      <p><b>Meeting time:</b> ${escapeHtml(booking.confirmedMeetingTime || booking.requestedMeetingTime || booking.startTime)}</p>
      <p><b>Meeting point:</b> ${escapeHtml(booking.meetingPoint)}</p>
      ${booking.arrivalMode === 'flight' ? `<p><b>Flight arrival:</b> ${escapeHtml(booking.flightDetails?.airport || '')} · ${escapeHtml(booking.flightDetails?.landingTime || '')}${booking.flightDetails?.flightNumber ? ` · ${escapeHtml(booking.flightDetails.flightNumber)}` : ''}</p>` : '<p><b>Arrival:</b> Already in the city</p>'}
      <p><b>Guide:</b> ${escapeHtml(guide.name)}</p>
      ${guide.email ? `<p><b>Guide email:</b> ${escapeHtml(guide.email)}</p>` : ''}
      ${guide.phone ? `<p><b>Guide phone:</b> ${escapeHtml(guide.phone)}</p>` : ''}
      <p><b>Travelers:</b> ${escapeHtml(booking.travelers)}</p>
      <p><b>Total:</b> $${escapeHtml(booking.totalPrice)}</p>
    </div>
    <p>Guide contact details are shared after successful payment so you can coordinate the meeting directly.</p>
  `
  );

  return sendEmail({
    to: tourist,
    subject: `TripStep booking confirmed — ${booking.ticketNumber}`,
    html
  });
};

module.exports.sendBookingRequestEmail = async function sendBookingRequestEmail({ booking, tourist, tour, guide }) {
  const date = formatDate(booking.startDate);
  const arrival =
    booking.arrivalMode === 'flight'
      ? `<p><b>Flight:</b> ${escapeHtml(booking.flightDetails?.flightNumber || 'Not provided')} · ${escapeHtml(booking.flightDetails?.airport || '')} · landing ${escapeHtml(booking.flightDetails?.landingTime || '')}</p><p><b>Earliest safe meeting:</b> ${escapeHtml(booking.flightDetails?.earliestMeetingTime || 'Calculated from arrival details')}</p>`
      : '<p><b>Arrival:</b> Tourist is already in the city</p>';
  const details = `<p><b>Tour:</b> ${escapeHtml(tour.title)}</p><p><b>Date:</b> ${escapeHtml(date)}</p><p><b>Requested meeting:</b> ${escapeHtml(booking.requestedMeetingTime || booking.startTime)}</p><p><b>Meeting point:</b> ${escapeHtml(booking.meetingPoint)}</p>${arrival}<p><b>Travelers:</b> ${escapeHtml(booking.travelers)}</p><p><b>Total:</b> $${escapeHtml(booking.totalPrice)}</p><p><b>Ticket:</b> ${escapeHtml(booking.ticketNumber)}</p>`;

  const messages = [
    sendEmail({
      to: tourist,
      subject: `Booking request received — ${booking.ticketNumber}`,
      html: shell(
        'Booking request received',
        `<h2>Hello ${escapeHtml(tourist.name)},</h2><p>Your request was recorded. No payment is required until the guide accepts it.</p>${details}<p>We will email you again when the guide responds.</p>`
      )
    }),
    sendEmail({
      to: guide,
      subject: `New booking request — ${booking.ticketNumber}`,
      html: shell(
        'New booking request',
        `<h2>Hello ${escapeHtml(guide.name)},</h2><p><b>${escapeHtml(tourist.name)}</b> requested your tour. Review it from Guide Studio.</p>${details}`
      )
    })
  ];

  const results = await Promise.allSettled(messages);
  const failures = results.filter((result) => result.status === 'rejected');
  if (failures.length) throw new Error(failures.map((item) => item.reason?.message || 'Email failed').join('; '));
  return results;
};

module.exports.sendCancellationEmail = async function sendCancellationEmail({
  recipient,
  booking,
  tour,
  cancelledBy,
  reason,
  refundAmount,
  cancellationFee
}) {
  const hadPayment = ['demo_paid', 'partially_refunded', 'refunded'].includes(booking.paymentStatus);
  const moneyDetails = hadPayment
    ? `<p><b>Refund:</b> $${escapeHtml(refundAmount)}</p><p><b>Cancellation fee:</b> $${escapeHtml(cancellationFee)}</p>`
    : '<p><b>No payment was charged for this booking.</b></p>';
  return sendEmail({
    to: recipient,
    subject: `Tour cancellation — ${booking.ticketNumber}`,
    html: shell(
      'Booking cancelled',
      `<h2>Booking cancelled</h2><p>Hello <b>${escapeHtml(recipient.name)}</b>,</p><p>The booking for <b>${escapeHtml(tour.title)}</b> was cancelled by the ${escapeHtml(cancelledBy)}.</p><p><b>Reason:</b> ${escapeHtml(reason || 'No reason provided')}</p>${moneyDetails}<p><b>Ticket:</b> ${escapeHtml(booking.ticketNumber)}</p>`
    )
  });
};

module.exports.sendAcceptancePaymentEmail = async function sendAcceptancePaymentEmail({
  tourist,
  booking,
  tour,
  guide
}) {
  const clientUrl = (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim();
  const paymentUrl = `${clientUrl}/payment/${booking._id}`;
  const expires = booking.paymentExpiresAt ? new Date(booking.paymentExpiresAt).toLocaleString('en-GB') : '';

  return sendEmail({
    to: tourist,
    subject: `Your trip was accepted — ${booking.ticketNumber}`,
    html: shell(
      'Guide accepted your trip',
      `<h2>Your meeting is agreed</h2><p>Hello <b>${escapeHtml(tourist.name)}</b>,</p><p>${escapeHtml(guide?.name || 'Your guide')} confirmed <b>${escapeHtml(tour.title)}</b> for <b>${escapeHtml(booking.confirmedMeetingTime || booking.requestedMeetingTime || booking.startTime)}</b> at <b>${escapeHtml(booking.meetingPoint)}</b>.</p><p>Your selected departure date is reserved exclusively for <b>24 hours</b>. Complete payment before <b>${escapeHtml(expires)}</b> to confirm your booking.</p><p><a href="${escapeHtml(paymentUrl)}" style="display:inline-block;padding:13px 22px;background:#0d5d83;color:white;text-decoration:none;border-radius:10px">Complete payment</a></p><p>If payment is not completed within 24 hours, the reservation will be released automatically and we will email you.</p>`
    )
  });
};

module.exports.sendPaymentExpiredEmail = async function sendPaymentExpiredEmail({ tourist, booking, tour }) {
  const clientUrl = (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim();
  const bookingsUrl = `${clientUrl}/bookings`;

  return sendEmail({
    to: tourist,
    subject: `TripStep payment time expired — ${booking.ticketNumber}`,
    html: shell(
      'Payment time expired',
      `<h2 style="color:#9f1239">Payment time expired</h2><p>Hello <b>${escapeHtml(tourist.name)}</b>,</p><p>Your reservation for <b>${escapeHtml(tour?.title || 'your trip')}</b> was automatically released because payment was not completed within the <b>24-hour payment window</b>.</p><p>The departure date can now be booked again if the guide still has it open.</p><p><b>Ticket:</b> ${escapeHtml(booking.ticketNumber)}</p><p><a href="${escapeHtml(bookingsUrl)}" style="display:inline-block;padding:13px 22px;background:#0d5d83;color:white;text-decoration:none;border-radius:10px">Open My Bookings</a></p>`
    )
  });
};

module.exports.sendGuidePaymentEmail = async function sendGuidePaymentEmail({ guide, tourist, booking, tour }) {
  return sendEmail({
    to: guide,
    subject: `Booking paid — ${booking.ticketNumber}`,
    html: shell(
      'Booking paid and confirmed',
      `<h2>Hello ${escapeHtml(guide.name)},</h2><p><b>${escapeHtml(tourist.name)}</b> completed payment for <b>${escapeHtml(tour.title)}</b>.</p><p><b>Date:</b> ${escapeHtml(formatDate(booking.startDate))}</p><p><b>Meeting time:</b> ${escapeHtml(booking.confirmedMeetingTime || booking.requestedMeetingTime || booking.startTime)}</p><p><b>Meeting point:</b> ${escapeHtml(booking.meetingPoint)}</p><p><b>Travelers:</b> ${escapeHtml(booking.travelers)}</p><p><b>Total:</b> $${escapeHtml(booking.totalPrice)}</p><p><b>Ticket:</b> ${escapeHtml(booking.ticketNumber)}</p>${tourist.email ? `<p><b>Tourist email:</b> ${escapeHtml(tourist.email)}</p>` : ''}`
    )
  });
};

module.exports.sendBookingRejectedEmail = async function sendBookingRejectedEmail({ tourist, booking, tour }) {
  return sendEmail({
    to: tourist,
    subject: `Booking request declined — ${booking.ticketNumber}`,
    html: shell(
      'Booking request declined',
      `<h2>Hello ${escapeHtml(tourist.name)},</h2><p>The guide could not accept your request for <b>${escapeHtml(tour?.title || 'your selected tour')}</b> on <b>${escapeHtml(formatDate(booking.startDate))}</b>.</p><p>No payment was charged. Please choose another date or tour.</p><p><b>Ticket:</b> ${escapeHtml(booking.ticketNumber)}</p>`
    )
  });
};

module.exports.sendTimeProposalEmail = async function sendTimeProposalEmail({ tourist, booking, tour, guide }) {
  const clientUrl = (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim();
  return sendEmail({
    to: tourist,
    subject: `New meeting time suggested — ${booking.ticketNumber}`,
    html: shell(
      'Guide suggested a new meeting time',
      `<h2>Hello ${escapeHtml(tourist.name)},</h2><p>${escapeHtml(guide?.name || 'Your guide')} suggested <b>${escapeHtml(booking.guideProposedMeetingTime)}</b> for <b>${escapeHtml(tour.title)}</b> on <b>${escapeHtml(formatDate(booking.startDate))}</b>.</p><p>Accept the time in My Bookings before payment opens.</p><p><a href="${escapeHtml(`${clientUrl}/bookings`)}" style="display:inline-block;padding:13px 22px;background:#0d5d83;color:white;text-decoration:none;border-radius:10px">Open My Bookings</a></p>`
    )
  });
};
