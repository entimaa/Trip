const Booking = require('../models/Booking');
const Notification = require('../models/Notification');
const { sendPaymentExpiredEmail } = require('./sendBookingEmail');

async function releaseExpiredPaymentLocks(tourId = null) {
  const now = new Date();
  const filter = {
    status: 'accepted',
    dateLocked: true,
    paymentExpiresAt: { $lte: now }
  };
  if (tourId) filter.tour = tourId;

  const candidates = await Booking.find(filter).select('_id');
  let released = 0;

  for (const candidate of candidates) {
    const booking = await Booking.findOneAndUpdate(
      {
        _id: candidate._id,
        status: 'accepted',
        dateLocked: true,
        paymentExpiresAt: { $lte: now }
      },
      {
        $set: {
          status: 'payment_expired',
          dateLocked: false,
          paymentStatus: 'failed'
        },
        $unset: { paymentExpiresAt: '' }
      },
      { new: true }
    )
      .populate('tour', 'title')
      .populate('tourist', 'name email')
      .populate('guide', 'name');

    if (!booking) continue;
    released += 1;

    try {
      await Notification.create({
        user: booking.tourist._id,
        title: 'Payment time expired',
        message: `Your reservation for “${booking.tour?.title || 'your trip'}” was automatically released because payment was not completed within 24 hours. You can book again if the date is still available.`,
        type: 'booking',
        link: '/bookings'
      });
    } catch (error) {
      console.error('Expiry notification failed:', error.message);
    }

    try {
      await sendPaymentExpiredEmail({
        tourist: booking.tourist,
        booking,
        tour: booking.tour,
        guide: booking.guide
      });
    } catch (error) {
      console.error('Payment expiry email failed:', error.message);
    }
  }

  return { modifiedCount: released };
}

module.exports = { releaseExpiredPaymentLocks };
