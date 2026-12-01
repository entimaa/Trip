import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { useNavigate, useParams } from 'react-router-dom';
import { CalendarDays, Clock3, CreditCard, LockKeyhole, MapPin, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import PriceBreakdown, { pricingFromBooking } from '../components/PriceBreakdown';

function validFutureExpiry(value) {
  const match = String(value || '').match(/^(0[1-9]|1[0-2])\/(\d{2})$/);
  if (!match) return false;
  const endOfMonth = new Date(2000 + Number(match[2]), Number(match[1]), 1);
  return endOfMonth > new Date();
}

export default function Payment() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { API, authHeader } = useAuth();
  const [booking, setBooking] = useState(null);
  const [form, setForm] = useState({ name: '', card: '', expiry: '', cvv: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(Date.now());

  const loadBooking = useCallback(async () => {
    try {
      const response = await axios.get(`${API}/bookings/my`, authHeader());
      const found = (response.data || []).find((item) => item._id === id) || null;
      setBooking(found);
      if (!found) setError('Booking not found.');
      else setError('');
    } catch (e) {
      setError(e.response?.data?.message || 'Could not load booking.');
    } finally {
      setLoading(false);
    }
  }, [API, id]);

  useEffect(() => {
    loadBooking();
  }, [loadBooking]);
  useEffect(() => {
    const clock = window.setInterval(() => setNow(Date.now()), 1000);
    const refresh = window.setInterval(loadBooking, 15000);
    return () => {
      window.clearInterval(clock);
      window.clearInterval(refresh);
    };
  }, [loadBooking]);

  const left = useMemo(
    () => (booking?.paymentExpiresAt ? Math.max(0, new Date(booking.paymentExpiresAt).getTime() - now) : 0),
    [booking, now]
  );
  const hours = Math.floor(left / 3600000),
    mins = Math.floor((left % 3600000) / 60000),
    secs = Math.floor((left % 60000) / 1000);
  const formatCard = (v) =>
    v
      .replace(/\D/g, '')
      .slice(0, 16)
      .replace(/(.{4})/g, '$1 ')
      .trim();
  const formatExpiry = (value) => {
    const digits = value.replace(/\D/g, '').slice(0, 4);
    return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
  };

  const submit = async () => {
    setError('');
    const digits = form.card.replace(/\D/g, '');
    if (!form.name.trim()) return setError('Enter the cardholder name.');
    if (!/^4\d{15}$/.test(digits)) return setError('Enter a valid 16-digit demo Visa card number starting with 4.');
    if (!validFutureExpiry(form.expiry)) return setError('Enter a valid future expiry date using MM/YY.');
    if (!/^\d{3,4}$/.test(form.cvv)) return setError('Enter a valid CVV.');
    if (left <= 0) return setError('This payment reservation has expired.');

    setBusy(true);
    try {
      await axios.put(
        `${API}/bookings/${id}/pay`,
        {
          cardholderName: form.name.trim(),
          cardNumber: digits,
          expiry: form.expiry,
          cvv: form.cvv
        },
        authHeader()
      );
      navigate('/bookings', { replace: true });
    } catch (e) {
      setError(e.response?.data?.message || 'Payment failed');
      if (e.response?.status === 409) await loadBooking();
    } finally {
      setBusy(false);
    }
  };

  if (loading)
    return (
      <main className="page">
        <div className="paymentPageCard">
          <h2>Secure Payment</h2>
          <p>Loading booking…</p>
        </div>
      </main>
    );
  if (!booking)
    return (
      <main className="page">
        <div className="paymentPageCard">
          <h2>Secure Payment</h2>
          <p>{error || 'Booking not found.'}</p>
          <button className="goldBtn" onClick={() => navigate('/bookings')}>
            Back to My Bookings
          </button>
        </div>
      </main>
    );
  if (booking.status !== 'accepted')
    return (
      <main className="page">
        <div className="paymentPageCard">
          <h2>Payment unavailable</h2>
          <p>
            This booking is currently <b>{booking.status.replaceAll('_', ' ')}</b>.
          </p>
          <button className="goldBtn" onClick={() => navigate('/bookings')}>
            Back to My Bookings
          </button>
        </div>
      </main>
    );

  return (
    <main className="page paymentPage">
      <div className="paymentPageHead">
        <span className="eyebrow dark">
          <LockKeyhole size={15} /> SECURE DEMO CHECKOUT
        </span>
        <h1>Complete your reservation</h1>
        <p>
          Your guide and you agreed on the meeting time. This departure date is reserved only for you during the payment
          window.
        </p>
      </div>
      <div className="paymentLayout">
        <section className="paymentSummary">
          <h3>Trip summary</h3>
          <h2>{booking.tour?.title}</h2>
          <div className="paymentFacts">
            <span>
              <CalendarDays /> {new Date(booking.startDate).toLocaleDateString()}
            </span>
            <span>
              <Clock3 /> {booking.confirmedMeetingTime || booking.requestedMeetingTime || booking.startTime}
            </span>
            <span>
              <Users /> {booking.travelers} traveler(s)
            </span>
            <span>
              <MapPin /> {booking.meetingPoint}
            </span>
          </div>
          <div className="paymentTimer">
            <b>
              {String(hours).padStart(2, '0')}:{String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
            </b>
            <span>remaining of your 24-hour payment window</span>
          </div>
          {Number(booking.pricing?.discountTotal || 0) > 0 && (
            <PriceBreakdown quote={pricingFromBooking(booking)} compact />
          )}
          <div className="paymentTotal">
            <span>Total</span>
            <strong>${Number(booking.totalPrice || 0).toFixed(2)}</strong>
          </div>
        </section>
        <section className="securePaymentForm">
          <div className="secureTitle">
            <ShieldCheck />
            <div>
              <h3>Secure Payment</h3>
              <p>Demo checkout for the graduation project</p>
            </div>
          </div>
          <label>
            Cardholder name
            <input
              value={form.name}
              autoComplete="cc-name"
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Name on card"
            />
          </label>
          <label>
            Card number
            <div className="cardInput">
              <CreditCard />
              <input
                inputMode="numeric"
                autoComplete="cc-number"
                value={form.card}
                onChange={(e) => setForm({ ...form, card: formatCard(e.target.value) })}
                placeholder="4000 0000 0000 0000"
              />
            </div>
          </label>
          <div className="paymentFieldRow">
            <label>
              Expiry
              <input
                value={form.expiry}
                inputMode="numeric"
                autoComplete="cc-exp"
                maxLength="5"
                onChange={(e) => setForm({ ...form, expiry: formatExpiry(e.target.value) })}
                placeholder="MM/YY"
              />
            </label>
            <label>
              CVV
              <input
                type="password"
                inputMode="numeric"
                autoComplete="cc-csc"
                maxLength="4"
                value={form.cvv}
                onChange={(e) => setForm({ ...form, cvv: e.target.value.replace(/\D/g, '') })}
                placeholder="•••"
              />
            </label>
          </div>
          <p className="paymentPrivacy">
            <LockKeyhole /> Full card details and CVV are validated for this demo request and are never stored in
            MongoDB.
          </p>
          {error && <p className="error">{error}</p>}
          <button className="goldBtn full" disabled={busy || left <= 0} onClick={submit}>
            {busy
              ? 'Processing…'
              : left <= 0
                ? 'Reservation expired'
                : `Pay $${Number(booking.totalPrice || 0).toFixed(2)} & Confirm`}
          </button>
        </section>
      </div>
    </main>
  );
}
