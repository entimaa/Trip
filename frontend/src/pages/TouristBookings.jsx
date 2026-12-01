import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  CalendarDays,
  Clock3,
  CreditCard,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Plane,
  RotateCcw,
  Star,
  Ticket,
  Users,
  XCircle,
  Receipt
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import LocationMap from '../components/LocationMap';
import { useUI } from '../components/UIProvider';
import { errorMessage, money } from '../utils/assets';
import PriceBreakdown, { pricingFromBooking } from '../components/PriceBreakdown';

const tabs = [
  ['all', 'All'],
  ['upcoming', 'Upcoming'],
  ['waiting', 'Waiting'],
  ['payment', 'Payment Required'],
  ['paid', 'Paid'],
  ['completed', 'Completed'],
  ['closed', 'Cancelled / Expired']
];

const PAID_STATUSES = ['demo_paid', 'partially_refunded', 'refunded'];
const activeTripStatuses = ['confirmed', 'preparing', 'guide_waiting', 'in_progress'];

function PaymentCountdown({ expiresAt, onExpired }) {
  const [now, setNow] = useState(Date.now());
  const expiredNotified = useRef(false);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const left = Math.max(0, new Date(expiresAt || 0).getTime() - now);
  useEffect(() => {
    if (left === 0 && expiresAt && !expiredNotified.current) {
      expiredNotified.current = true;
      onExpired?.();
    }
  }, [left, expiresAt, onExpired]);
  const hours = Math.floor(left / 3600000);
  const minutes = Math.floor((left % 3600000) / 60000);
  const seconds = Math.floor((left % 60000) / 1000);
  return (
    <strong className={left <= 60 * 60000 ? 'countdownDanger' : ''}>
      {String(hours).padStart(2, '0')}:{String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
    </strong>
  );
}

function matchesTab(booking, tab) {
  if (tab === 'all') return true;
  if (tab === 'upcoming') return activeTripStatuses.includes(booking.status);
  if (tab === 'waiting') return booking.status === 'pending';
  if (tab === 'payment') return booking.status === 'accepted';
  if (tab === 'paid') return PAID_STATUSES.includes(booking.paymentStatus);
  if (tab === 'completed') return booking.status === 'completed';
  if (tab === 'closed') return ['cancelled', 'rejected', 'payment_expired'].includes(booking.status);
  return true;
}

export default function TouristBookings() {
  const { API, authHeader } = useAuth();
  const navigate = useNavigate();
  const [bookings, setBookings] = useState([]);
  const [review, setReview] = useState({});
  const [tab, setTab] = useState('all');

  const { toast, confirm } = useUI();
  const load = () =>
    axios
      .get(`${API}/bookings/my`, authHeader())
      .then((r) => setBookings(r.data || []))
      .catch(console.error);
  useEffect(() => {
    load();
  }, [API]);
  useEffect(() => {
    const timer = setInterval(load, 60000);
    return () => clearInterval(timer);
  }, [API]);

  const paidStats = useMemo(() => {
    const paid = bookings.filter((b) => PAID_STATUSES.includes(b.paymentStatus));
    return {
      count: paid.length,
      total: paid.reduce((sum, b) => sum + Number(b.totalPrice || 0), 0),
      refunded: paid.reduce((sum, b) => sum + Number(b.cancellation?.refundAmount || 0), 0),
      saved: paid.reduce((sum, b) => sum + Number(b.pricing?.discountTotal || 0), 0)
    };
  }, [bookings]);
  const filtered = useMemo(() => bookings.filter((b) => matchesTab(b, tab)), [bookings, tab]);
  const counts = useMemo(
    () => Object.fromEntries(tabs.map(([key]) => [key, bookings.filter((b) => matchesTab(b, key)).length])),
    [bookings]
  );

  const sendReview = async (id) => {
    const f = review[id] || {};
    if (!Number(f.rating)) return toast.warning('Please choose a 1–5 star rating first.');
    try {
      const data = new FormData();
      data.append('bookingId', id);
      data.append('rating', Number(f.rating));
      data.append('comment', f.comment || '');
      Array.from(f.photos || [])
        .slice(0, 6)
        .forEach((file) => data.append('photos', file));
      await axios.post(`${API}/reviews`, data, {
        headers: { ...authHeader().headers, 'Content-Type': 'multipart/form-data' }
      });
      toast.success('Thank you! Your review was published.');
      load();
    } catch (e) {
      toast.error(errorMessage(e, 'Could not save review'));
    }
  };

  const cancel = async (b) => {
    try {
      const previewResponse = await axios.get(`${API}/bookings/${b._id}/cancellation-preview`, authHeader());
      const preview = previewResponse.data || { refundAmount: 0, cancellationFee: 0 };
      const paid = b.paymentStatus === 'demo_paid';
      const details = paid
        ? `Refund: $${Number(preview.refundAmount || 0).toFixed(2)} · Cancellation fee: $${Number(preview.cancellationFee || 0).toFixed(2)}`
        : 'No payment has been charged, so no refund or cancellation fee is required.';
      const reason = await confirm({
        title: `Cancel “${b.tour?.title}”?`,
        message: details,
        danger: true,
        confirmLabel: 'Cancel booking',
        cancelLabel: 'Keep booking',
        input: { label: 'Reason for cancelling (optional)', placeholder: 'e.g. My travel plans changed' }
      });
      if (reason === null) return;
      await axios.put(
        `${API}/bookings/${b._id}/cancel-tourist`,
        { reason: reason || 'Tourist cancellation' },
        authHeader()
      );
      toast.success('Your booking was cancelled.');
      load();
    } catch (e) {
      toast.error(errorMessage(e, 'Could not cancel'));
    }
  };

  const bookAgain = (b) => navigate(`/tours?book=${b.tour?._id}`);
  const acceptSuggestedTime = async (b) => {
    try {
      await axios.put(`${API}/bookings/${b._id}/accept-proposed-time`, {}, authHeader());
      toast.success('Meeting time agreed. Your 24-hour payment window is open.');
      await load();
    } catch (e) {
      toast.error(errorMessage(e, 'Could not accept the suggested meeting time'));
    }
  };
  const declineSuggestedTime = async (b) => {
    try {
      await axios.put(`${API}/bookings/${b._id}/decline-proposed-time`, {}, authHeader());
      toast.info('The guide was told you prefer your original time.');
      await load();
    } catch (e) {
      toast.error(errorMessage(e, 'Could not decline the suggested meeting time'));
    }
  };
  const phoneHref = (phone) => `tel:${String(phone || '').replace(/[^+\d]/g, '')}`;
  const whatsappHref = (phone) => `https://wa.me/${String(phone || '').replace(/\D/g, '')}`;

  return (
    <main className="page touristBookingsPage">
      <div className="pageTitle">
        <span className="eyebrow dark">Your journeys</span>
        <h2>My Bookings</h2>
        <p>
          Request a trip first. Payment opens only after guide approval, and guide contact details unlock only after
          successful payment.
        </p>
      </div>

      <div className="bookingTabs">
        {tabs.map(([key, label]) => (
          <button type="button" key={key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>
            <span>{label}</span>
            <b>{counts[key] || 0}</b>
          </button>
        ))}
      </div>

      {tab === 'paid' && (
        <div className="paidSummary">
          <div>
            <small>Paid bookings</small>
            <b>{paidStats.count}</b>
          </div>
          <div>
            <small>Total paid</small>
            <b>{money(paidStats.total)}</b>
          </div>
          <div>
            <small>Refunded</small>
            <b>{money(paidStats.refunded)}</b>
          </div>
          <div className="saving">
            <small>You saved with discounts</small>
            <b>{money(paidStats.saved)}</b>
          </div>
        </div>
      )}

      <div className="journeyGrid">
        {filtered.map((b) => (
          <article className="journeyCard" key={b._id}>
            <div className="journeyContent">
              <div className="journeyHead">
                <div>
                  <span className="eyebrow dark">{b.ticketNumber}</span>
                  <h3>{b.tour?.title}</h3>
                </div>
                <em className={`status ${b.status}`}>{b.status.replaceAll('_', ' ')}</em>
              </div>

              <div className="bookingFacts">
                <span>
                  <CalendarDays /> {new Date(b.startDate).toLocaleDateString()} –{' '}
                  {new Date(b.endDate).toLocaleDateString()}
                </span>
                <span>
                  <Clock3 />{' '}
                  {b.confirmedMeetingTime || b.guideProposedMeetingTime || b.requestedMeetingTime || b.startTime}
                </span>
                <span>
                  <Users /> {b.travelers}
                </span>
                <span>
                  <MapPin /> {b.meetingPoint}
                </span>
              </div>
              <div className="arrivalBookingSummary">
                {b.arrivalMode === 'flight' ? (
                  <>
                    <Plane />
                    <div>
                      <small>FLIGHT ARRIVAL</small>
                      <b>
                        {b.flightDetails?.airport || 'Airport'} · {b.flightDetails?.landingTime || '—'}
                      </b>
                      <span>
                        {b.flightDetails?.flightNumber ? `${b.flightDetails.flightNumber} · ` : ''}Airport buffer{' '}
                        {b.flightDetails?.airportBufferMinutes || 0} min · travel{' '}
                        {b.flightDetails?.travelToMeetingMinutes || 0} min · earliest safe meeting{' '}
                        {b.flightDetails?.earliestMeetingTime || '—'}
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <MapPin />
                    <div>
                      <small>ARRIVAL</small>
                      <b>Already in the city</b>
                      <span>No airport timing restriction applies.</span>
                    </div>
                  </>
                )}
              </div>

              {b.status === 'pending' && b.meetingStatus !== 'guide_proposed' && (
                <div className="waitingPayment">
                  <Plane />
                  <div>
                    <b>Waiting for guide approval</b>
                    <p>
                      You requested {b.requestedMeetingTime || b.startTime} at {b.meetingPoint}. No card details are
                      required yet. The guide can accept this time or suggest another valid time.
                    </p>
                  </div>
                </div>
              )}
              {b.status === 'pending' && b.meetingStatus === 'guide_proposed' && (
                <div className="meetingProposalCard">
                  <Clock3 />
                  <div>
                    <span className="eyebrow dark">GUIDE TIME SUGGESTION</span>
                    <h4>{b.guideProposedMeetingTime}</h4>
                    <p>
                      Your guide suggested this meeting time instead of <b>{b.requestedMeetingTime || b.startTime}</b>.
                      Payment will open only if you accept it.
                    </p>
                    <div>
                      <button type="button" className="goldBtn" onClick={() => acceptSuggestedTime(b)}>
                        Accept {b.guideProposedMeetingTime}
                      </button>
                      <button type="button" className="outlineBtn" onClick={() => declineSuggestedTime(b)}>
                        Keep my original request
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {b.status === 'accepted' && (
                <div className="visaPanel acceptedPaymentCallout">
                  <div className="paymentCalloutTop">
                    <h4>
                      <CreditCard /> Guide accepted your request
                    </h4>
                    {b.paymentExpiresAt && (
                      <div className="paymentCountdown">
                        <small>PAY WITHIN</small>
                        <PaymentCountdown expiresAt={b.paymentExpiresAt} onExpired={load} />
                      </div>
                    )}
                  </div>
                  <p>
                    <b>
                      Your meeting is agreed for {b.confirmedMeetingTime || b.startTime} at {b.meetingPoint}.
                    </b>{' '}
                    Complete payment within 24 hours to confirm this booking.
                  </p>
                  <button className="goldBtn" onClick={() => navigate(`/payment/${b._id}`)}>
                    Pay Now →
                  </button>
                </div>
              )}

              {b.status === 'payment_expired' && (
                <div className="expiredPayment">
                  <b>Payment time expired</b>
                  <p>
                    Your reservation was automatically cancelled because payment was not completed within 24 hours. The
                    departure date has been released for booking again.
                  </p>
                  <button className="outlineBtn" onClick={() => bookAgain(b)}>
                    <RotateCcw /> Book Again
                  </button>
                </div>
              )}

              {b.status === 'rejected' && (
                <div className="expiredPayment rejectedState">
                  <b>Request not accepted</b>
                  <p>The guide could not accept this request. You can choose another available departure.</p>
                  <button className="outlineBtn" onClick={() => bookAgain(b)}>
                    <RotateCcw /> Choose Another Date
                  </button>
                </div>
              )}

              {b.guideContactUnlocked && b.guide && (
                <section className="guideContactCard">
                  <div>
                    <span className="eyebrow dark">CONFIRMED BOOKING</span>
                    <h4>Your Guide Contact</h4>
                    <p>
                      Contact details are shared only after successful payment so you can coordinate the meeting safely.
                    </p>
                  </div>
                  <div className="guideContactIdentity">
                    <b>{b.guide.name}</b>
                    {b.guide.email && (
                      <a href={`mailto:${b.guide.email}`}>
                        <Mail /> {b.guide.email}
                      </a>
                    )}
                    {b.guide.phone && (
                      <a href={phoneHref(b.guide.phone)}>
                        <Phone /> {b.guide.phone}
                      </a>
                    )}
                  </div>
                  {b.guide.phone && (
                    <div className="guideContactActions">
                      <a className="outlineBtn" href={phoneHref(b.guide.phone)}>
                        <Phone /> Call Guide
                      </a>
                      <a className="goldBtn" href={whatsappHref(b.guide.phone)} target="_blank" rel="noreferrer">
                        <MessageCircle /> WhatsApp
                      </a>
                    </div>
                  )}
                </section>
              )}

              {!['cancelled', 'completed', 'rejected', 'in_progress', 'payment_expired'].includes(b.status) && (
                <button className="reject cancelBookingBtn" onClick={() => cancel(b)}>
                  <XCircle /> Cancel booking
                </button>
              )}

              <div className="miniTicket">
                <Ticket />
                <div>
                  <small>Digital ticket</small>
                  <b>{b.ticketNumber}</b>
                </div>
                <strong>{money(b.totalPrice)}</strong>
              </div>
              {Number(b.pricing?.discountTotal || 0) > 0 && <PriceBreakdown quote={pricingFromBooking(b)} compact />}
              {PAID_STATUSES.includes(b.paymentStatus) && (
                <button
                  type="button"
                  className="outlineBtn darkOutline receiptBtn"
                  onClick={() => navigate(`/receipt/${b._id}`)}
                >
                  <Receipt size={16} /> View receipt
                </button>
              )}
              {b.route?.length > 0 && (
                <div className="routeList">
                  <h4>Guide itinerary</h4>
                  {b.route.map((r, i) => (
                    <p key={i}>
                      <b>{i + 1}</b>
                      {r}
                    </p>
                  ))}
                </div>
              )}
              <LocationMap
                location={b.route?.[0] || b.meetingPoint}
                title={b.route?.[0] ? 'First destination' : 'Meeting point'}
              />

              {b.status === 'completed' &&
                (b.touristReview ? (
                  <div className="savedTravelerReview">
                    <div>
                      <span>YOUR VERIFIED REVIEW</span>
                      <strong>
                        {'★'.repeat(b.touristReview.rating)}
                        {'☆'.repeat(5 - b.touristReview.rating)}
                      </strong>
                    </div>
                    <p>{b.touristReview.comment || 'Rating submitted without a written comment.'}</p>
                    <small>Published on the guide and tour profile.</small>
                  </div>
                ) : (
                  <div className="reviewBox travelerReviewComposer">
                    <div>
                      <div className="starPicker" aria-label="Choose rating">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button
                            type="button"
                            key={n}
                            className={Number(review[b._id]?.rating || 0) >= n ? 'active' : ''}
                            onClick={() => setReview({ ...review, [b._id]: { ...review[b._id], rating: n } })}
                          >
                            ★
                          </button>
                        ))}
                      </div>
                      <small className="ratingHint">Choose 1–5 stars</small>
                    </div>
                    <textarea
                      placeholder="Share your experience with future travelers…"
                      value={review[b._id]?.comment || ''}
                      onChange={(e) => setReview({ ...review, [b._id]: { ...review[b._id], comment: e.target.value } })}
                    />
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      onChange={(e) => setReview({ ...review, [b._id]: { ...review[b._id], photos: e.target.files } })}
                    />
                    <button className="goldBtn" onClick={() => sendReview(b._id)}>
                      <Star /> Publish verified review
                    </button>
                  </div>
                ))}
            </div>
          </article>
        ))}
        {!filtered.length && (
          <div className="bookingEmptyState">
            <Ticket />
            <h3>No bookings in this section</h3>
            <p>Your booking activity will appear here automatically.</p>
          </div>
        )}
      </div>
    </main>
  );
}
