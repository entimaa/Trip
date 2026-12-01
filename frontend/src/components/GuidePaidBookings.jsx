import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { CircleDollarSign, Download, Ticket, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { money } from '../utils/assets';

const LABEL = { demo_paid: 'Paid', partially_refunded: 'Partially refunded', refunded: 'Refunded' };
const monthKey = (d) => (d ? new Date(d).toISOString().slice(0, 7) : '');

/** Guide Studio section: every booking a traveler has paid for, with earnings totals and CSV export. */
export default function GuidePaidBookings() {
  const { API, authHeader } = useAuth();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [month, setMonth] = useState('all');

  useEffect(() => {
    axios
      .get(`${API}/bookings/guide/paid`, authHeader())
      .then(({ data }) => setRows(Array.isArray(data) ? data : []))
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, [API, authHeader]);

  const months = useMemo(
    () => [...new Set(rows.map((b) => monthKey(b.startDate)))].filter(Boolean).sort().reverse(),
    [rows]
  );
  const list = useMemo(() => rows.filter((b) => month === 'all' || monthKey(b.startDate) === month), [rows, month]);
  const totals = useMemo(() => {
    const gross = list.reduce((s, b) => s + Number(b.totalPrice || 0), 0);
    const refunded = list.reduce((s, b) => s + Number(b.cancellation?.refundAmount || 0), 0);
    return {
      count: list.length,
      travelers: list.reduce((s, b) => s + Number(b.travelers || 0), 0),
      gross,
      refunded,
      net: gross - refunded,
      upcoming: list.filter((b) => new Date(b.startDate) >= new Date() && b.paymentStatus === 'demo_paid').length
    };
  }, [list]);

  const exportCsv = () => {
    const head = [
      'Ticket',
      'Tour',
      'Tourist',
      'Email',
      'Start date',
      'Travelers',
      'Paid amount',
      'Refund',
      'Payment status',
      'Trip status'
    ];
    const lines = list.map((b) => [
      b.ticketNumber,
      b.tour?.title,
      b.tourist?.name,
      b.tourist?.email,
      new Date(b.startDate).toISOString().slice(0, 10),
      b.travelers,
      b.totalPrice,
      b.cancellation?.refundAmount || 0,
      LABEL[b.paymentStatus] || b.paymentStatus,
      b.status
    ]);
    const csv = [head, ...lines]
      .map((r) => r.map((v) => `"${String(v ?? '').replaceAll('"', '""')}"`).join(','))
      .join('\n');
    const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `tripstep-paid-bookings-${month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="guidePaidSection">
      <div className="paidHeader">
        <div>
          <span className="eyebrow dark">Earnings</span>
          <h2>Paid bookings</h2>
          <p className="mutedText">
            Every booking a traveler has paid for. Contact details of these travelers are shared with you.
          </p>
        </div>
        <div className="paidControls">
          <select value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Month">
            <option value="all">All months</option>
            {months.map((m) => (
              <option key={m} value={m}>
                {new Date(`${m}-15`).toLocaleDateString('en', { month: 'long', year: 'numeric' })}
              </option>
            ))}
          </select>
          <button type="button" className="outlineBtn darkOutline" disabled={!list.length} onClick={exportCsv}>
            <Download size={16} /> Export CSV
          </button>
        </div>
      </div>
      <div className="paidSummary">
        <div>
          <small>Paid bookings</small>
          <b>{totals.count}</b>
        </div>
        <div>
          <small>Travelers</small>
          <b>{totals.travelers}</b>
        </div>
        <div>
          <small>Gross paid</small>
          <b>{money(totals.gross)}</b>
        </div>
        <div>
          <small>Refunded</small>
          <b>{money(totals.refunded)}</b>
        </div>
        <div className="saving">
          <small>Net earnings</small>
          <b>{money(totals.net)}</b>
        </div>
        <div>
          <small>Upcoming paid trips</small>
          <b>{totals.upcoming}</b>
        </div>
      </div>
      {loading ? (
        <div className="skeleton line" />
      ) : list.length === 0 ? (
        <div className="emptyState">
          <CircleDollarSign size={42} />
          <h3>No paid bookings yet</h3>
          <p>When a traveler pays, the booking appears here.</p>
        </div>
      ) : (
        <div className="paidTable" role="table">
          <div className="paidRow head" role="row">
            <span>Ticket</span>
            <span>Tour & traveler</span>
            <span>Date</span>
            <span>Travelers</span>
            <span>Amount</span>
            <span>Status</span>
          </div>
          {list.map((b) => (
            <div className="paidRow" role="row" key={b._id}>
              <span>
                <Ticket size={14} /> {b.ticketNumber}
              </span>
              <span>
                <b>{b.tour?.title}</b>
                <small>
                  {b.tourist?.name} · {b.tourist?.email}
                </small>
              </span>
              <span>
                {new Date(b.startDate).toLocaleDateString('en-GB')}
                <small>{b.confirmedMeetingTime || b.startTime}</small>
              </span>
              <span>
                <Users size={14} /> {b.travelers}
              </span>
              <span>
                <b>{money(b.totalPrice)}</b>
                {Number(b.pricing?.discountTotal || 0) > 0 && (
                  <small>incl. −{money(b.pricing.discountTotal)} discount</small>
                )}
              </span>
              <span>
                <em className={`status ${b.paymentStatus}`}>{LABEL[b.paymentStatus] || b.paymentStatus}</em>
                <small>{b.status.replaceAll('_', ' ')}</small>
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
