import { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';
import {
  BadgeCheck,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Clock3,
  DollarSign,
  Edit3,
  Eye,
  EyeOff,
  Home,
  MapPin,
  Plane,
  Plus,
  Search,
  Star,
  Trash2,
  UploadCloud,
  Users,
  Video,
  XCircle,
  AlertTriangle,
  CircleDollarSign
} from 'lucide-react';
import GuidePaidBookings from '../components/GuidePaidBookings';
import { useAuth } from '../context/AuthContext';

const nextStatuses = ['confirmed', 'preparing', 'guide_waiting', 'in_progress', 'completed'];
const blankTour = {
  title: '',
  city: '',
  description: '',
  price: '',
  duration: '',
  capacity: 20,
  durationDays: 1,
  startTime: '09:00',
  availableFrom: '09:00',
  availableUntil: '18:00',
  airportBufferMinutes: 90,
  slotMinutes: 30,
  meetingPoint: '',
  meetingPoints: [{ label: '', address: '', travelFromAirportMinutes: 30 }],
  itinerary: '',
  videoUrl: '',
  availableDates: []
};
const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function GuideDatePicker({ value, onChange }) {
  const selected = new Set(value || []);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const horizon = new Date(today);
  horizon.setDate(horizon.getDate() + 60);
  const months = [];
  const cursor = new Date(today.getFullYear(), today.getMonth(), 1);
  const last = new Date(horizon.getFullYear(), horizon.getMonth(), 1);
  while (cursor <= last) {
    months.push(new Date(cursor));
    cursor.setMonth(cursor.getMonth() + 1);
  }
  const toggle = (k) => onChange(selected.has(k) ? [...selected].filter((x) => x !== k) : [...selected, k].sort());
  return (
    <div className="guideDatePicker">
      {months.map((month) => {
        const y = month.getFullYear(),
          m = month.getMonth(),
          first = new Date(y, m, 1).getDay(),
          days = new Date(y, m + 1, 0).getDate();
        return (
          <section className="calendarMonth" key={`${y}-${m}`}>
            <h4>{month.toLocaleString('en', { month: 'long', year: 'numeric' })}</h4>
            <div className="calendarWeek">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((x) => (
                <span key={x}>{x}</span>
              ))}
            </div>
            <div className="calendarGrid guideCalendarGrid">
              {Array.from({ length: first }).map((_, i) => (
                <i key={i} />
              ))}
              {Array.from({ length: days }, (_, i) => i + 1).map((d) => {
                const date = new Date(y, m, d),
                  k = dayKey(date),
                  disabled = date < today || date > horizon;
                return (
                  <button
                    type="button"
                    key={k}
                    disabled={disabled}
                    className={selected.has(k) ? 'selected available' : 'unavailable'}
                    onClick={() => toggle(k)}
                  >
                    <b>{d}</b>
                    <small>{disabled ? 'Outside window' : selected.has(k) ? 'Open' : 'Closed'}</small>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
      <p className="muted">
        Open realistic departure dates for the next 60 days. Dates outside the booking window stay disabled.
      </p>
    </div>
  );
}

export default function GuideDashboard() {
  const { API, authHeader } = useAuth();
  const [profile, setProfile] = useState(null);
  const [contactPhone, setContactPhone] = useState('');
  const [tours, setTours] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [tourImage, setTourImage] = useState(null);
  const [tourVideo, setTourVideo] = useState(null);
  const [tour, setTour] = useState(blankTour);
  const [ratingForms, setRatingForms] = useState({});
  const [editingTourId, setEditingTourId] = useState(null);
  const [activeSection, setActiveSection] = useState('overview');
  const [reviews, setReviews] = useState([]);
  const [calendarHistory, setCalendarHistory] = useState([]);
  const [ticketSearch, setTicketSearch] = useState('');
  const [ticketStatus, setTicketStatus] = useState('all');
  const [ticketSort, setTicketSort] = useState('upcoming');
  const [ticketPage, setTicketPage] = useState(1);
  const [ticketLoading, setTicketLoading] = useState(false);
  const [bookingMeta, setBookingMeta] = useState({ total: 0, totalPages: 1, counts: { all: 0 } });
  const [toast, setToast] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [dialogReason, setDialogReason] = useState('');
  const [proposalTimes, setProposalTimes] = useState({});

  const notify = (message, type = 'success') => {
    setToast({ message, type });
    window.clearTimeout(window.__guideToastTimer);
    window.__guideToastTimer = window.setTimeout(() => setToast(null), 3200);
  };

  const loadTickets = useCallback(async () => {
    setTicketLoading(true);
    try {
      const response = await axios.get(`${API}/bookings/guide/tickets`, {
        ...authHeader(),
        params: { page: ticketPage, limit: 20, status: ticketStatus, search: ticketSearch.trim(), sort: ticketSort }
      });
      setBookings(response.data?.items || []);
      setBookingMeta(response.data || { total: 0, totalPages: 1, counts: { all: 0 } });
    } catch (error) {
      console.error(error);
    } finally {
      setTicketLoading(false);
    }
  }, [API, ticketPage, ticketStatus, ticketSearch, ticketSort]);

  const load = useCallback(async () => {
    try {
      const [profileRes, toursRes, historyRes] = await Promise.all([
        axios.get(`${API}/guides/me`, authHeader()),
        axios.get(`${API}/tours/my`, authHeader()),
        axios.get(`${API}/tours/my/calendar-history`, authHeader())
      ]);
      setProfile(profileRes.data);
      setContactPhone(profileRes.data?.phone || '');
      setTours(toursRes.data);
      setCalendarHistory(historyRes.data || []);
      if (profileRes.data?._id) {
        const reviewRes = await axios.get(`${API}/reviews/guide/${profileRes.data._id}`);
        setReviews(reviewRes.data || []);
      }
    } catch (error) {
      console.error(error);
    }
  }, [API]);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    const timer = setTimeout(loadTickets, ticketSearch ? 300 : 0);
    return () => clearTimeout(timer);
  }, [loadTickets]);

  const action = async (id, type) => {
    try {
      const response = await axios.put(`${API}/bookings/${id}/${type}`, {}, authHeader());
      notify(response.data?.message || 'Action completed');
      loadTickets();
      load();
    } catch (error) {
      notify(error.response?.data?.message || 'Action failed', 'error');
    }
  };

  const proposeTime = async (booking) => {
    const meetingTime = String(proposalTimes[booking._id] || '').trim();
    if (!meetingTime) return notify('Choose a new meeting time first.', 'error');
    try {
      const response = await axios.put(`${API}/bookings/${booking._id}/propose-time`, { meetingTime }, authHeader());
      notify(response.data?.message || 'New meeting time suggested');
      loadTickets();
      load();
    } catch (error) {
      notify(error.response?.data?.message || 'Could not suggest meeting time', 'error');
    }
  };

  const updateStatus = async (id, status) => {
    try {
      await axios.put(`${API}/bookings/${id}/status`, { status }, authHeader());
      loadTickets();
      load();
    } catch (error) {
      notify(error.response?.data?.message || 'Could not update status', 'error');
    }
  };

  const rateTourist = async (bookingId) => {
    const form = ratingForms[bookingId] || {};
    try {
      const data = new FormData();
      data.append('rating', Number(form.rating));
      data.append('comment', form.comment || '');
      Array.from(form.photos || [])
        .slice(0, 6)
        .forEach((file) => data.append('photos', file));
      await axios.put(`${API}/bookings/${bookingId}/rate-tourist`, data, {
        headers: { ...authHeader().headers, 'Content-Type': 'multipart/form-data' }
      });
      notify('Tourist rating saved');
      loadTickets();
      load();
    } catch (error) {
      notify(error.response?.data?.message || 'Could not save rating', 'error');
    }
  };

  const cancelBookingAsGuide = (booking) => {
    setDialogReason('');
    setDialog({ type: 'cancelBooking', booking });
  };

  const confirmCancelBooking = async () => {
    if (!dialogReason.trim()) return notify('Please enter a cancellation reason.', 'error');
    try {
      const response = await axios.put(
        `${API}/bookings/${dialog.booking._id}/cancel-guide`,
        { reason: dialogReason.trim() },
        authHeader()
      );
      notify(response.data?.message || 'Booking cancelled');
      setDialog(null);
      setDialogReason('');
      loadTickets();
      load();
    } catch (error) {
      notify(error.response?.data?.message || 'Could not cancel booking', 'error');
    }
  };

  const startEditTour = (item) => {
    setEditingTourId(item._id);
    setTour({
      title: item.title || '',
      city: item.city || '',
      description: item.description || '',
      price: item.price || '',
      duration: item.duration || '',
      capacity: item.capacity || 20,
      durationDays: item.durationDays || 1,
      startTime: item.availableFrom || item.startTime || '09:00',
      availableFrom: item.availableFrom || item.startTime || '09:00',
      availableUntil: item.availableUntil || '18:00',
      airportBufferMinutes: item.airportBufferMinutes || 90,
      slotMinutes: item.slotMinutes || 30,
      meetingPoint: item.meetingPoint || '',
      meetingPoints: (item.meetingPoints?.length
        ? item.meetingPoints
        : [{ label: item.meetingPoint || '', address: item.meetingPoint || '', travelFromAirportMinutes: 30 }]
      ).map((x) => ({
        label: x.label || '',
        address: x.address || '',
        travelFromAirportMinutes: Number(x.travelFromAirportMinutes || 0)
      })),
      itinerary: (item.itinerary || []).join('\n'),
      videoUrl: item.videoUrl || '',
      availableDates: (item.availableDates || [])
        .filter((x) => x.enabled !== false && new Date(x.date) >= new Date().setHours(0, 0, 0, 0))
        .map((x) => new Date(x.date).toISOString().slice(0, 10))
    });
    setTourImage(null);
    setTourVideo(null);
    setActiveSection('create');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const saveTour = async (e) => {
    e.preventDefault();
    try {
      const formData = new FormData();
      Object.entries(tour).forEach(([key, value]) =>
        formData.append(key, ['meetingPoints', 'availableDates'].includes(key) ? JSON.stringify(value) : value)
      );
      if (tourImage) formData.append('image', tourImage);
      if (tourVideo) formData.append('video', tourVideo);
      const config = { headers: { ...authHeader().headers, 'Content-Type': 'multipart/form-data' } };
      if (editingTourId) {
        await axios.put(`${API}/tours/${editingTourId}`, formData, config);
        setEditingTourId(null);
      } else {
        await axios.post(`${API}/tours`, formData, config);
      }
      setTour(blankTour);
      setTourImage(null);
      setTourVideo(null);
      load();
    } catch (error) {
      notify(error.response?.data?.message || 'Could not save tour', 'error');
    }
  };

  const toggleTourVisibility = async (item) => {
    try {
      const response = await axios.put(
        `${API}/tours/${item._id}/publish`,
        { isPublished: item.isPublished === false },
        authHeader()
      );
      notify(response.data?.message || 'Tour visibility updated');
      load();
    } catch (error) {
      notify(error.response?.data?.message || 'Could not update tour visibility', 'error');
    }
  };

  const removeOrCancelTour = (item) => {
    setDialogReason('');
    setDialog({ type: 'deleteTour', tour: item });
  };

  const confirmDeleteTour = async () => {
    const item = dialog.tour;
    try {
      await axios.delete(`${API}/tours/${item._id}`, authHeader());
      notify('Tour deleted');
      setDialog(null);
      load();
    } catch (error) {
      if (error.response?.status === 409) {
        setDialog({ type: 'cancelTour', tour: item, message: error.response.data.message });
      } else notify(error.response?.data?.message || 'Could not delete tour', 'error');
    }
  };

  const confirmCancelTour = async () => {
    if (!dialogReason.trim()) return notify('Please enter a cancellation reason.', 'error');
    try {
      const response = await axios.put(
        `${API}/tours/${dialog.tour._id}/cancel`,
        { reason: dialogReason.trim() },
        authHeader()
      );
      notify(response.data?.message || 'Tour cancelled');
      setDialog(null);
      setDialogReason('');
      load();
    } catch (error) {
      notify(error.response?.data?.message || 'Could not cancel tour', 'error');
    }
  };

  const saveContactPhone = async () => {
    try {
      const response = await axios.put(`${API}/guides/me`, { phone: contactPhone.trim() }, authHeader());
      setProfile(response.data);
      notify('Private booking contact saved. It will be shared only after payment.');
    } catch (error) {
      notify(error.response?.data?.message || 'Could not save contact phone', 'error');
    }
  };

  const updateMeetingPoint = (index, field, value) =>
    setTour((current) => ({
      ...current,
      meetingPoints: current.meetingPoints.map((point, i) =>
        i === index ? { ...point, [field]: field === 'travelFromAirportMinutes' ? Number(value) : value } : point
      )
    }));
  const addMeetingPoint = () =>
    setTour((current) => ({
      ...current,
      meetingPoints: [...current.meetingPoints, { label: '', address: '', travelFromAirportMinutes: 30 }]
    }));
  const removeMeetingPoint = (index) =>
    setTour((current) => ({
      ...current,
      meetingPoints:
        current.meetingPoints.length <= 1 ? current.meetingPoints : current.meetingPoints.filter((_, i) => i !== index)
    }));

  const getImage = (image) => {
    if (!image) return '';
    if (/^https?:|^data:|^blob:/.test(image)) return image;
    try {
      return `${new URL(API, window.location.origin).origin}${image.startsWith('/') ? image : `/${image}`}`;
    } catch {
      return image;
    }
  };
  const pending = bookingMeta.counts?.pending || 0;
  const completed = bookingMeta.counts?.completed || 0;
  const upcoming = ['pending', 'accepted', 'confirmed', 'preparing', 'guide_waiting', 'in_progress'].reduce(
    (sum, key) => sum + (bookingMeta.counts?.[key] || 0),
    0
  );

  const navItems = [
    ['overview', Home, 'Overview'],
    ['bookings', CalendarDays, 'Bookings'],
    ['paid', CircleDollarSign, 'Paid Bookings'],
    ['calendar', CalendarDays, 'Calendar Archive'],
    ['tours', MapPin, 'My Tours'],
    ['create', Plus, editingTourId ? 'Edit Tour' : 'Add Tour'],
    ['reviews', Star, 'Reviews']
  ];

  const Stars = ({ value = 0 }) => (
    <span className="starDisplay" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={17} fill={n <= Math.round(value) ? 'currentColor' : 'none'} />
      ))}
    </span>
  );

  return (
    <main className="guideWorkspace">
      <aside className="guideSidebar">
        <div className="guideSidebarBrand">
          <span>Guide Studio</span>
          <strong>{profile?.name || 'My Workspace'}</strong>
        </div>
        <nav>
          {navItems.map(([key, Icon, label]) => (
            <button key={key} className={activeSection === key ? 'active' : ''} onClick={() => setActiveSection(key)}>
              <Icon size={19} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        {profile && (
          <div className="guideSidebarRating">
            <small>PUBLIC RATING</small>
            <div>
              <Stars value={profile.rating || 0} />
              <b>{profile.rating || 0}</b>
            </div>
            <span>{profile.reviewCount || 0} reviews</span>
          </div>
        )}
      </aside>

      <div className="guideContent">
        <header className="guideCommandHeader">
          <div>
            <span className="eyebrow dark">GUIDE COMMAND CENTER</span>
            <h1>
              {activeSection === 'overview'
                ? `Welcome${profile?.name ? `, ${profile.name.split(' ')[0]}` : ''}`
                : navItems.find(([key]) => key === activeSection)?.[2]}
            </h1>
            <p>
              {activeSection === 'overview'
                ? 'Your bookings, departures and guest experience at a glance.'
                : 'Manage this area with a clear, focused workflow.'}
            </p>
          </div>
          <div className="guideHeaderActions">
            <button className="guideHeaderGhost" onClick={() => setActiveSection('bookings')}>
              <CalendarDays size={17} /> Requests <b>{pending}</b>
            </button>
            <button className="guideHeaderPrimary" onClick={() => setActiveSection('create')}>
              <Plus size={17} /> New tour
            </button>
          </div>
        </header>

        {profile && (
          <motion.div
            className={`approvalBanner ${profile.approvalStatus}`}
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
          >
            {profile.isApproved ? <BadgeCheck /> : <Clock />}
            <div>
              <b>{profile.isApproved ? 'Approved Guide' : 'Waiting Admin Approval'}</b>
              <p>
                Your public rating: ⭐ {profile.rating || 0} ({profile.reviewCount || 0} reviews)
              </p>
            </div>
          </motion.div>
        )}

        {activeSection === 'overview' && (
          <>
            <div className="stats guideStats">
              {[
                ['Pending requests', pending],
                ['Upcoming trips', upcoming],
                ['Completed', completed],
                ['Guide rating', `${profile?.rating || 0} ★`]
              ].map(([k, v], i) => (
                <motion.div
                  className="statCard"
                  key={k}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.08 }}
                  whileHover={{ y: -6 }}
                >
                  <b>{k}</b>
                  <h2>{v}</h2>
                </motion.div>
              ))}
            </div>
            <section className="guideOverviewTours panel">
              <div className="guideOverviewToursHead">
                <div>
                  <span className="eyebrow dark">YOUR EXPERIENCES</span>
                  <h3>Four tours at a glance</h3>
                </div>
                <button type="button" className="guideHeaderGhost" onClick={() => setActiveSection('tours')}>
                  Manage all tours
                </button>
              </div>
              {tours.length ? (
                <div className="guideOverviewTourGrid">
                  {tours.slice(0, 4).map((t) => (
                    <article key={t._id} className="guideOverviewTourCard">
                      <div className="guideOverviewTourMedia">
                        {t.video ? (
                          <video src={getImage(t.video)} poster={getImage(t.image)} muted preload="metadata" />
                        ) : t.image ? (
                          <img src={getImage(t.image)} alt={t.title} />
                        ) : (
                          <div className="tourImageFallback">
                            <MapPin size={26} />
                          </div>
                        )}
                        <span className={`visibilityBadge ${t.isPublished === false ? 'hidden' : 'visible'}`}>
                          {t.isPublished === false ? 'Hidden' : 'Live'}
                        </span>
                      </div>
                      <div>
                        <small>
                          <MapPin size={13} />
                          {t.city}
                        </small>
                        <h4>{t.title}</h4>
                        <b>${Number(t.price || 0).toFixed(0)} / traveler</b>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="emptyGuideState compact">
                  <MapPin size={26} />
                  <h3>No tours yet</h3>
                  <p>Create your first tour to feature it here.</p>
                </div>
              )}
            </section>
            <section className="guideOverviewGrid">
              <div className="panel">
                <h3>
                  <CalendarDays /> Next bookings
                </h3>
                {bookings.slice(0, 3).map((b) => (
                  <div className="guideMiniRow" key={b._id}>
                    <div>
                      <b>{b.tour?.title}</b>
                      <span>
                        {b.tourist?.name} · {b.travelers} travelers
                      </span>
                    </div>
                    <em className={`status ${b.status}`}>{b.status.replace('_', ' ')}</em>
                  </div>
                ))}
                {!bookings.length && <p className="muted">No bookings yet.</p>}
                <button className="goldBtn" onClick={() => setActiveSection('bookings')}>
                  View all bookings
                </button>
              </div>
              <div className="panel">
                <h3>
                  <Star /> Recent reviews
                </h3>
                {reviews.slice(0, 3).map((r) => (
                  <div className="reviewMini" key={r._id}>
                    <div>
                      <b>{r.author?.name || 'Verified traveler'}</b>
                      <Stars value={r.rating} />
                    </div>
                    <p>{r.comment || 'No written comment.'}</p>
                  </div>
                ))}
                {!reviews.length && (
                  <p className="muted">No reviews yet. Completed trips can be reviewed by tourists.</p>
                )}
                <button className="goldBtn" onClick={() => setActiveSection('reviews')}>
                  View all reviews
                </button>
              </div>
              <div className="panel guidePrivateContact">
                <h3>Private booking contact</h3>
                <p className="muted">
                  This phone number is hidden from public profiles and booking requests. TripStep shares it with the
                  tourist only after successful payment.
                </p>
                <input
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="+972 50 123 4567"
                />
                <button type="button" className="goldBtn" onClick={saveContactPhone}>
                  Save contact phone
                </button>
              </div>
            </section>
          </>
        )}

        {activeSection === 'bookings' && (
          <section className="guideBookingsSection">
            <div className="sectionAction modernSectionHead">
              <div>
                <span className="eyebrow dark">TRIP OPERATIONS</span>
                <h2>Bookings</h2>
                <p className="muted">
                  Built for large booking volumes: search, filter, sort and move through tickets 20 at a time.
                </p>
              </div>
              <span className="countPill">{bookingMeta.counts?.all || 0} total</span>
            </div>
            <div className="ticketToolbar">
              <label className="ticketSearch">
                <Search size={18} />
                <input
                  value={ticketSearch}
                  onChange={(e) => {
                    setTicketSearch(e.target.value);
                    setTicketPage(1);
                  }}
                  placeholder="Search ticket, tourist or tour..."
                />
              </label>
              <select
                value={ticketSort}
                onChange={(e) => {
                  setTicketSort(e.target.value);
                  setTicketPage(1);
                }}
              >
                <option value="upcoming">Upcoming first</option>
                <option value="newest">Newest requests</option>
                <option value="oldest">Oldest requests</option>
                <option value="price_high">Highest total</option>
                <option value="price_low">Lowest total</option>
              </select>
            </div>
            <div className="ticketStatusTabs">
              {[
                'all',
                'pending',
                'accepted',
                'payment_expired',
                'confirmed',
                'preparing',
                'guide_waiting',
                'in_progress',
                'completed',
                'cancelled',
                'rejected'
              ].map((status) => (
                <button
                  type="button"
                  key={status}
                  className={ticketStatus === status ? 'active' : ''}
                  onClick={() => {
                    setTicketStatus(status);
                    setTicketPage(1);
                  }}
                >
                  <span>{status.replace('_', ' ')}</span>
                  <b>{bookingMeta.counts?.[status] || 0}</b>
                </button>
              ))}
            </div>
            {ticketLoading && <div className="ticketLoading">Loading booking tickets…</div>}
            {bookings.length === 0 && (
              <div className="emptyGuideState">
                <CalendarDays size={30} />
                <h3>No bookings yet</h3>
                <p>
                  Booking requests appear here before payment. Accept first; the tourist then receives the Visa payment
                  step.
                </p>
              </div>
            )}
            <div className="modernBookingList">
              <AnimatePresence>
                {bookings.map((b, index) => (
                  <motion.article
                    className="modernBookingCard"
                    key={b._id}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ delay: index * 0.04 }}
                  >
                    <div className="bookingCardTop">
                      <div className="bookingIdentity">
                        <span className="bookingTicket">{b.ticketNumber}</span>
                        <h3>{b.tour?.title}</h3>
                        <span className="bookingGuest">
                          <Users size={15} />
                          {b.tourist?.name} · {b.travelers} traveler{b.travelers === 1 ? '' : 's'}
                        </span>
                      </div>
                      <em className={`status ${b.status}`}>{b.status.replace('_', ' ')}</em>
                    </div>
                    <div className="bookingQuickFacts">
                      <span>
                        <CalendarDays size={17} />
                        <small>DATE</small>
                        <b>{new Date(b.startDate).toLocaleDateString()}</b>
                      </span>
                      <span>
                        <Clock3 size={17} />
                        <small>MEETING TIME</small>
                        <b>
                          {b.confirmedMeetingTime ||
                            b.guideProposedMeetingTime ||
                            b.requestedMeetingTime ||
                            b.startTime}
                        </b>
                      </span>
                      <span>
                        <MapPin size={17} />
                        <small>MEETING</small>
                        <b>{b.meetingPoint || 'Not set'}</b>
                      </span>
                      <span>
                        <DollarSign size={17} />
                        <small>TOTAL</small>
                        <b>${b.totalPrice}</b>
                      </span>
                    </div>
                    <div className="meetingRequestDetail">
                      <div>
                        <small>TOURIST REQUEST</small>
                        <b>{b.requestedMeetingTime || b.startTime}</b>
                        <span>
                          {b.meetingStatus === 'guide_proposed'
                            ? `You suggested ${b.guideProposedMeetingTime}`
                            : b.meetingStatus === 'agreed'
                              ? 'Meeting time agreed'
                              : 'Waiting for your response'}
                        </span>
                      </div>
                      {b.arrivalMode === 'flight' ? (
                        <div>
                          <Plane size={18} />
                          <b>{b.flightDetails?.airport || 'Arrival airport'}</b>
                          <span>
                            {b.flightDetails?.flightNumber ? `${b.flightDetails.flightNumber} · ` : ''}lands{' '}
                            {b.flightDetails?.landingTime || '—'} · earliest safe{' '}
                            {b.flightDetails?.earliestMeetingTime || '—'}
                          </span>
                        </div>
                      ) : (
                        <div>
                          <MapPin size={18} />
                          <b>Already in the city</b>
                          <span>No airport buffer needed</span>
                        </div>
                      )}
                      {b.meetingNotes && <p>{b.meetingNotes}</p>}
                    </div>
                    {b.route?.length > 0 && (
                      <div className="routeChips">
                        {b.route.map((r, i) => (
                          <span key={i}>
                            <b>{i + 1}</b>
                            {r}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="bookingActionsBar">
                      {b.status === 'pending' && (
                        <>
                          {b.meetingStatus !== 'guide_proposed' && (
                            <button className="actionBtn primary" onClick={() => action(b._id, 'accept')}>
                              <CheckCircle2 size={17} /> Accept requested time
                            </button>
                          )}
                          <div className="proposeTimeControl">
                            <input
                              type="time"
                              min={b.tour?.availableFrom || b.tour?.startTime || '00:00'}
                              max={b.tour?.availableUntil || '23:59'}
                              value={proposalTimes[b._id] || ''}
                              onChange={(e) => setProposalTimes({ ...proposalTimes, [b._id]: e.target.value })}
                            />
                            <button type="button" className="actionBtn secondary" onClick={() => proposeTime(b)}>
                              <Clock3 size={17} /> Suggest another time
                            </button>
                          </div>
                          {b.meetingStatus === 'guide_proposed' && (
                            <span className="proposalWaiting">
                              Waiting for tourist to confirm {b.guideProposedMeetingTime}
                            </span>
                          )}
                          <button className="actionBtn subtleDanger" onClick={() => action(b._id, 'reject')}>
                            <XCircle size={17} /> Reject
                          </button>
                        </>
                      )}
                      {!['pending', 'accepted', 'payment_expired', 'rejected', 'cancelled', 'completed'].includes(
                        b.status
                      ) && (
                        <label className="statusControl">
                          <span>Trip status</span>
                          <select value={b.status} onChange={(e) => updateStatus(b._id, e.target.value)}>
                            {nextStatuses.map((s) => (
                              <option value={s} key={s}>
                                {s.replace('_', ' ')}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      {!['cancelled', 'completed', 'rejected', 'payment_expired'].includes(b.status) && (
                        <button className="actionBtn ghostDanger" onClick={() => cancelBookingAsGuide(b)}>
                          <XCircle size={17} /> Cancel trip
                        </button>
                      )}
                    </div>
                    {b.status === 'cancelled' && b.cancellation && (
                      <div className="cancellationSummary">
                        <b>Cancelled by {b.cancellation.cancelledBy}</b>
                        <p>{b.cancellation.reason}</p>
                        <span>
                          Refund: ${Number(b.cancellation.refundAmount || 0).toFixed(2)} · Guide penalty: $
                          {Number(b.cancellation.guidePenaltyAmount || 0).toFixed(2)}
                        </span>
                      </div>
                    )}
                    {b.status === 'completed' && !b.guideRatingForTourist?.rating && (
                      <div className="reviewBox guideRate">
                        <select
                          value={ratingForms[b._id]?.rating || ''}
                          onChange={(e) =>
                            setRatingForms({
                              ...ratingForms,
                              [b._id]: { ...ratingForms[b._id], rating: e.target.value }
                            })
                          }
                        >
                          <option value="">Rate tourist</option>
                          {[1, 2, 3, 4, 5].map((n) => (
                            <option key={n} value={n}>
                              {n} star{n > 1 ? 's' : ''}
                            </option>
                          ))}
                        </select>
                        <input
                          placeholder="Comment"
                          onChange={(e) =>
                            setRatingForms({
                              ...ratingForms,
                              [b._id]: { ...ratingForms[b._id], comment: e.target.value }
                            })
                          }
                        />
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          multiple
                          onChange={(e) =>
                            setRatingForms({
                              ...ratingForms,
                              [b._id]: { ...ratingForms[b._id], photos: e.target.files }
                            })
                          }
                        />
                        <button className="actionBtn primary" onClick={() => rateTourist(b._id)}>
                          <Star size={17} /> Save rating
                        </button>
                      </div>
                    )}
                    {b.guideRatingForTourist?.rating && (
                      <p className="ratingSaved">
                        You rated this tourist: {'★'.repeat(b.guideRatingForTourist.rating)}{' '}
                        {b.guideRatingForTourist.comment}
                      </p>
                    )}
                  </motion.article>
                ))}
              </AnimatePresence>
            </div>
            {bookingMeta.totalPages > 1 && (
              <div className="ticketPagination">
                <button
                  type="button"
                  disabled={ticketPage <= 1}
                  onClick={() => setTicketPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft size={18} /> Previous
                </button>
                <span>
                  Page <b>{ticketPage}</b> of <b>{bookingMeta.totalPages}</b> · {bookingMeta.total} matching tickets
                </span>
                <button
                  type="button"
                  disabled={ticketPage >= bookingMeta.totalPages}
                  onClick={() => setTicketPage((p) => Math.min(bookingMeta.totalPages, p + 1))}
                >
                  Next <ChevronRight size={18} />
                </button>
              </div>
            )}
          </section>
        )}

        {activeSection === 'paid' && <GuidePaidBookings />}

        {activeSection === 'calendar' && (
          <section className="guideCalendarArchive">
            <div className="sectionAction modernSectionHead">
              <div>
                <span className="eyebrow dark">MONTHLY HISTORY</span>
                <h2>Calendar Archive</h2>
                <p className="muted">
                  Past opened dates stay here even when nobody booked them. This keeps a reliable monthly record.
                </p>
              </div>
            </div>
            {[...new Set(calendarHistory.map((x) => x.month))].map((month) => (
              <section className="panel" key={month}>
                <h3>{new Date(`${month}-01T00:00:00`).toLocaleString('en', { month: 'long', year: 'numeric' })}</h3>
                <div className="archiveDayGrid">
                  {calendarHistory
                    .filter((x) => x.month === month)
                    .map((x) => (
                      <div className={`archiveDay ${x.status}`} key={`${x.tourId}-${x.date}`}>
                        <b>{new Date(`${x.date}T00:00:00`).toLocaleDateString()}</b>
                        <span>{x.tourTitle}</span>
                        <em>
                          {x.status === 'booked'
                            ? `${x.bookings} booking(s) · ${x.travelers} traveler(s)`
                            : 'Not booked'}
                        </em>
                      </div>
                    ))}
                </div>
              </section>
            ))}
            {!calendarHistory.length && (
              <div className="emptyGuideState">
                <CalendarDays />
                <h3>No archived dates yet</h3>
                <p>Past dates that you previously opened will appear here automatically.</p>
              </div>
            )}
          </section>
        )}

        {activeSection === 'create' && (
          <motion.form
            className="panel guideTourForm"
            onSubmit={saveTour}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <h3>
              <Plus /> {editingTourId ? 'Edit Tour' : 'Create Tour'}
            </h3>
            <p className="muted">You control the complete plan. Tourists only select from the dates you open.</p>
            <div className="twoCols">
              <input
                required
                placeholder="Tour title"
                value={tour.title}
                onChange={(e) => setTour({ ...tour, title: e.target.value })}
              />
              <input
                required
                placeholder="City / country"
                value={tour.city}
                onChange={(e) => setTour({ ...tour, city: e.target.value })}
              />
              <input
                required
                type="number"
                min="0"
                placeholder="Price per traveler"
                value={tour.price}
                onChange={(e) => setTour({ ...tour, price: e.target.value })}
              />
              <input
                required
                placeholder="Display duration e.g. 5 days / 4 nights"
                value={tour.duration}
                onChange={(e) => setTour({ ...tour, duration: e.target.value })}
              />
              <input
                required
                type="number"
                min="1"
                max="30"
                placeholder="Duration in days"
                value={tour.durationDays}
                onChange={(e) => setTour({ ...tour, durationDays: e.target.value })}
              />
              <label className="inlineField">
                <span>Meeting starts from</span>
                <input
                  required
                  type="time"
                  value={tour.availableFrom}
                  onChange={(e) => setTour({ ...tour, availableFrom: e.target.value, startTime: e.target.value })}
                />
              </label>
              <label className="inlineField">
                <span>Meeting starts until</span>
                <input
                  required
                  type="time"
                  value={tour.availableUntil}
                  onChange={(e) => setTour({ ...tour, availableUntil: e.target.value })}
                />
              </label>
              <label className="inlineField">
                <span>Airport exit buffer (minutes)</span>
                <input
                  required
                  type="number"
                  min="30"
                  max="240"
                  value={tour.airportBufferMinutes}
                  onChange={(e) => setTour({ ...tour, airportBufferMinutes: Number(e.target.value) })}
                />
              </label>
              <label className="inlineField">
                <span>Time slot</span>
                <select
                  value={tour.slotMinutes}
                  onChange={(e) => setTour({ ...tour, slotMinutes: Number(e.target.value) })}
                >
                  <option value={30}>30 minutes</option>
                  <option value={60}>60 minutes</option>
                </select>
              </label>
              <input
                required
                type="number"
                min="1"
                max="20"
                placeholder="Capacity"
                value={tour.capacity}
                onChange={(e) => setTour({ ...tour, capacity: e.target.value })}
              />
            </div>
            <section className="guideMeetingPointEditor">
              <div className="editorHead">
                <div>
                  <h4>
                    <MapPin /> Guide-approved meeting points
                  </h4>
                  <p className="muted">
                    Add safe places the tourist may choose. Travel minutes are used only when the tourist lands by
                    plane.
                  </p>
                </div>
                <button type="button" className="outlineBtn" onClick={addMeetingPoint}>
                  <Plus size={16} /> Add point
                </button>
              </div>
              {tour.meetingPoints.map((point, index) => (
                <div className="meetingPointRow" key={index}>
                  <input
                    required
                    placeholder="Label e.g. Dizengoff Square"
                    value={point.label}
                    onChange={(e) => updateMeetingPoint(index, 'label', e.target.value)}
                  />
                  <input
                    required
                    placeholder="Address / clear meeting description"
                    value={point.address}
                    onChange={(e) => updateMeetingPoint(index, 'address', e.target.value)}
                  />
                  <label>
                    <span>Minutes from airport</span>
                    <input
                      required
                      type="number"
                      min="0"
                      max="240"
                      value={point.travelFromAirportMinutes}
                      onChange={(e) => updateMeetingPoint(index, 'travelFromAirportMinutes', e.target.value)}
                    />
                  </label>
                  {tour.meetingPoints.length > 1 && (
                    <button type="button" className="removeMeetingPoint" onClick={() => removeMeetingPoint(index)}>
                      <XCircle size={17} />
                    </button>
                  )}
                </div>
              ))}
            </section>
            <textarea
              required
              placeholder="Full tour description"
              value={tour.description}
              onChange={(e) => setTour({ ...tour, description: e.target.value })}
            />
            <textarea
              required
              placeholder={'Itinerary - one destination / activity per line'}
              value={tour.itinerary}
              onChange={(e) => setTour({ ...tour, itinerary: e.target.value })}
            />
            <div className="availabilityEditor">
              <h4>
                <CalendarDays /> Open departure dates
              </h4>
              <GuideDatePicker
                value={tour.availableDates}
                onChange={(dates) => setTour({ ...tour, availableDates: dates })}
              />
            </div>
            <div className="tourMediaUploadGrid">
              <label className="uploadBox">
                <UploadCloud />
                <div>
                  <h4>Upload Tour Cover</h4>
                  <p>JPG / PNG / WEBP</p>
                </div>
                <input
                  hidden
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setTourImage(e.target.files?.[0] || null)}
                />
              </label>
              <label className="uploadBox videoUpload">
                <Video />
                <div>
                  <h4>Choose Trip Video</h4>
                  <p>MP4 / WEBM / MOV · max 60 MB</p>
                </div>
                <input
                  hidden
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  onChange={(e) => setTourVideo(e.target.files?.[0] || null)}
                />
              </label>
            </div>
            <div className="tourMediaPreviews">
              {tourImage && <img className="preview" src={URL.createObjectURL(tourImage)} alt="Tour preview" />}
              {tourVideo && <video className="previewVideo" src={URL.createObjectURL(tourVideo)} controls />}
            </div>
            <div className="row">
              <button className="goldBtn full">{editingTourId ? 'Save Changes' : 'Add Tour'}</button>
              {editingTourId && (
                <button
                  type="button"
                  className="reject"
                  onClick={() => {
                    setEditingTourId(null);
                    setTour(blankTour);
                    setTourImage(null);
                    setTourVideo(null);
                  }}
                >
                  Cancel edit
                </button>
              )}
            </div>
          </motion.form>
        )}

        {activeSection === 'tours' && (
          <section className="guideToursSection">
            <div className="sectionAction modernSectionHead">
              <div>
                <span className="eyebrow dark">YOUR CATALOG</span>
                <h2>My Tours</h2>
                <p className="muted">Keep your experiences polished, visible and ready to book.</p>
              </div>
              <button className="addTourBtn" onClick={() => setActiveSection('create')}>
                <Plus size={18} /> Create new tour
              </button>
            </div>
            <div className="modernTourGrid">
              {tours.map((t) => (
                <motion.article className="modernTourCard" key={t._id} whileHover={{ y: -5 }}>
                  <div className="modernTourMedia">
                    {t.video ? (
                      <video src={getImage(t.video)} poster={getImage(t.image)} controls preload="metadata" />
                    ) : t.image ? (
                      <img src={getImage(t.image)} alt={t.title} />
                    ) : (
                      <div className="tourImageFallback">
                        <MapPin size={32} />
                      </div>
                    )}
                    <div className="tourMediaBadges">
                      <em className={`status ${t.status || 'active'}`}>{t.status || 'active'}</em>
                      <span className={`visibilityBadge ${t.isPublished === false ? 'hidden' : 'visible'}`}>
                        {t.isPublished === false ? <EyeOff size={14} /> : <Eye size={14} />}{' '}
                        {t.isPublished === false ? 'Hidden' : 'Live'}
                      </span>
                    </div>
                  </div>
                  <div className="modernTourBody">
                    <div className="tourTitleRow">
                      <div>
                        <span className="tourLocation">
                          <MapPin size={15} />
                          {t.city}
                        </span>
                        <h3>{t.title}</h3>
                      </div>
                      <span className="tourPrice">
                        <small>from</small>${t.price}
                      </span>
                    </div>
                    <p className="tourDescription">{t.description}</p>
                    <div className="tourMeta">
                      <span>
                        <Clock3 size={16} />
                        {t.duration}
                      </span>
                      <span>
                        <Users size={16} />
                        Up to {t.capacity || 20}
                      </span>
                    </div>
                    {t.cancellationReason && <p className="error">Reason: {t.cancellationReason}</p>}
                    <div className="tourActionStrip">
                      <button className="tourAction edit" onClick={() => startEditTour(t)}>
                        <Edit3 size={16} /> Edit
                      </button>
                      {t.status !== 'cancelled' && (
                        <button className="tourAction visibility" onClick={() => toggleTourVisibility(t)}>
                          {t.isPublished === false ? <Eye size={16} /> : <EyeOff size={16} />}{' '}
                          {t.isPublished === false ? 'Publish' : 'Hide'}
                        </button>
                      )}
                      {t.status !== 'cancelled' && (
                        <button
                          className="tourAction delete"
                          title="Delete or cancel tour"
                          onClick={() => removeOrCancelTour(t)}
                        >
                          <Trash2 size={16} />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                </motion.article>
              ))}
            </div>
            {!tours.length && (
              <div className="emptyGuideState">
                <MapPin size={30} />
                <h3>No tours created</h3>
                <p>Create your first experience and start receiving bookings.</p>
              </div>
            )}
          </section>
        )}

        {activeSection === 'reviews' && (
          <section className="reviewsSection">
            <div className="ratingHero">
              <div>
                <span>YOUR GUIDE RATING</span>
                <strong>{Number(profile?.rating || 0).toFixed(1)}</strong>
                <Stars value={profile?.rating || 0} />
                <p>
                  Based on {profile?.reviewCount || reviews.length} verified trip review
                  {(profile?.reviewCount || reviews.length) === 1 ? '' : 's'}
                </p>
              </div>
            </div>
            <div className="reviewList">
              {reviews.map((r) => (
                <article className="card reviewCard" key={r._id}>
                  <div className="reviewCardHead">
                    <div>
                      <b>{r.author?.name || 'Verified traveler'}</b>
                      <small>
                        {r.tour?.title}
                        {r.tour?.city ? ` · ${r.tour.city}` : ''}
                      </small>
                    </div>
                    <Stars value={r.rating} />
                  </div>
                  <p>{r.comment || 'No written comment.'}</p>
                  {r.photos?.length > 0 && (
                    <div className="reviewPhotos">
                      {r.photos.map((x, i) => (
                        <img key={i} src={getImage(x)} alt="Review" />
                      ))}
                    </div>
                  )}
                  <time>{new Date(r.createdAt).toLocaleDateString()}</time>
                </article>
              ))}
              {!reviews.length && (
                <div className="card">
                  <h3>
                    <Star /> No reviews yet
                  </h3>
                  <p>
                    Tourists can leave a 1–5 star review after a completed booking. Your average rating will appear here
                    automatically.
                  </p>
                </div>
              )}
            </div>
          </section>
        )}
      </div>
      <AnimatePresence>
        {toast && (
          <motion.div
            className={`guideToast ${toast.type}`}
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
          >
            <CheckCircle2 size={18} />
            <span>{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {dialog && (
          <motion.div
            className="guideDialogBackdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setDialog(null);
            }}
          >
            <motion.section
              className="guideDialog"
              initial={{ opacity: 0, scale: 0.97, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98 }}
              role="dialog"
              aria-modal="true"
            >
              <div className="guideDialogIcon">
                <AlertTriangle />
              </div>
              <h3>
                {dialog.type === 'cancelBooking'
                  ? 'Cancel this trip?'
                  : dialog.type === 'cancelTour'
                    ? 'Cancel this tour?'
                    : 'Delete this tour?'}
              </h3>
              <p>
                {dialog.type === 'cancelBooking'
                  ? `The tourist will be notified and the applicable refund will be recorded for ${dialog.booking?.tour?.title}.`
                  : dialog.type === 'cancelTour'
                    ? dialog.message || 'This tour has booking history, so it must be cancelled rather than deleted.'
                    : 'Permanent deletion is available only when this tour has no booking history.'}
              </p>
              {dialog.type !== 'deleteTour' && (
                <label>
                  Reason
                  <textarea
                    autoFocus
                    value={dialogReason}
                    onChange={(e) => setDialogReason(e.target.value)}
                    placeholder="Explain the reason clearly for the traveler…"
                  />
                </label>
              )}
              <div className="guideDialogActions">
                <button
                  className="dialogKeep"
                  onClick={() => {
                    setDialog(null);
                    setDialogReason('');
                  }}
                >
                  Keep it
                </button>
                <button
                  className="dialogDanger"
                  onClick={
                    dialog.type === 'cancelBooking'
                      ? confirmCancelBooking
                      : dialog.type === 'cancelTour'
                        ? confirmCancelTour
                        : confirmDeleteTour
                  }
                >
                  {dialog.type === 'deleteTour' ? 'Delete permanently' : 'Confirm cancellation'}
                </button>
              </div>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
