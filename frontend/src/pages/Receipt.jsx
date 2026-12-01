import { useEffect, useState } from 'react';
import axios from 'axios';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Printer } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import PriceBreakdown, { pricingFromBooking } from '../components/PriceBreakdown';
import { errorMessage, money } from '../utils/assets';
import logo from '../assets/logo.svg';

const fmt = (d) =>
  d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '—';
const PAYMENT_LABEL = { demo_paid: 'Paid', partially_refunded: 'Partially refunded', refunded: 'Refunded' };

/** Printable receipt of a paid booking (tourist only). */
export default function Receipt() {
  const { id } = useParams();
  const { API, authHeader, user } = useAuth();
  const [booking, setBooking] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    axios
      .get(`${API}/bookings/my`, authHeader())
      .then(({ data }) => {
        const found = (data || []).find((b) => b._id === id);
        if (!found) setError('Receipt not found.');
        else if (!PAYMENT_LABEL[found.paymentStatus]) setError('This booking has not been paid yet.');
        else setBooking(found);
      })
      .catch((e) => setError(errorMessage(e, 'Could not load the receipt')));
  }, [API, authHeader, id]);

  if (error)
    return (
      <main className="page">
        <div className="emptyState">
          <h3>{error}</h3>
          <Link className="goldBtn" to="/bookings">
            Back to My Bookings
          </Link>
        </div>
      </main>
    );
  if (!booking)
    return (
      <main className="page">
        <div className="detailLoading">Loading receipt…</div>
      </main>
    );

  const refund = Number(booking.cancellation?.refundAmount || 0);
  return (
    <main className="page receiptPage">
      <div className="receiptToolbar noPrint">
        <Link to="/bookings" className="textLink">
          <ArrowLeft size={16} /> My Bookings
        </Link>
        <button type="button" className="goldBtn" onClick={() => window.print()}>
          <Printer size={17} /> Print / Save as PDF
        </button>
      </div>
      <article className="receiptSheet">
        <header>
          <img src={logo} alt="TripStep" />
          <div>
            <h2>Payment receipt</h2>
            <span className={`status ${booking.paymentStatus}`}>{PAYMENT_LABEL[booking.paymentStatus]}</span>
          </div>
        </header>
        <div className="receiptMeta">
          <div>
            <small>Receipt / ticket</small>
            <b>{booking.ticketNumber}</b>
          </div>
          <div>
            <small>Paid on</small>
            <b>{fmt(booking.paidAt || booking.updatedAt)}</b>
          </div>
          <div>
            <small>Card</small>
            <b>Visa •••• {booking.cardLast4 || '----'}</b>
          </div>
          <div>
            <small>Billed to</small>
            <b>{user?.name}</b>
            <span>{user?.email}</span>
          </div>
        </div>
        <table className="receiptTable">
          <tbody>
            <tr>
              <th>Tour</th>
              <td>{booking.tour?.title}</td>
            </tr>
            <tr>
              <th>Destination</th>
              <td>{booking.tour?.city}</td>
            </tr>
            <tr>
              <th>Guide</th>
              <td>{booking.guide?.name}</td>
            </tr>
            <tr>
              <th>Dates</th>
              <td>
                {fmt(booking.startDate)} – {fmt(booking.endDate)}
              </td>
            </tr>
            <tr>
              <th>Meeting</th>
              <td>
                {booking.confirmedMeetingTime || booking.startTime} · {booking.meetingPoint}
              </td>
            </tr>
            <tr>
              <th>Travelers</th>
              <td>{booking.travelers}</td>
            </tr>
          </tbody>
        </table>
        <PriceBreakdown quote={pricingFromBooking(booking)} />
        {refund > 0 && (
          <p className="receiptRefund">
            Refunded after cancellation: <b>{money(refund)}</b>
          </p>
        )}
        <footer>
          Demo payment for a graduation project — no real card was charged. Thank you for travelling with TripStep.
        </footer>
      </article>
    </main>
  );
}
