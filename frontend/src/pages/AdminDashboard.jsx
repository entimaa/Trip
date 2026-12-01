import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BarChart3,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Compass,
  FileDown,
  Globe2,
  Languages,
  LayoutDashboard,
  Map as MapIcon,
  Menu,
  MessageSquareText,
  MessageCircle,
  HelpCircle,
  TicketPercent,
  Search,
  ShieldAlert,
  Activity,
  Star,
  Trash2,
  UserRound,
  Users,
  X,
  XCircle
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import AdminDiscounts from '../components/admin/AdminDiscounts';
import AdminFaq from '../components/admin/AdminFaq';
import AdminComments from '../components/admin/AdminComments';

const sections = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'tourists', label: 'Tourists', icon: Users },
  { id: 'guides', label: 'Guides', icon: UserRound },
  { id: 'tours', label: 'Tours', icon: Compass },
  { id: 'bookings', label: 'Bookings', icon: BookOpenCheck },
  { id: 'schedules', label: 'Guide Schedules', icon: CalendarDays },
  { id: 'reviews', label: 'Reviews', icon: Star },
  { id: 'messages', label: 'Messages', icon: MessageSquareText },
  { id: 'discounts', label: 'Discounts', icon: TicketPercent },
  { id: 'comments', label: 'Comments', icon: MessageCircle },
  { id: 'faq', label: 'FAQ', icon: HelpCircle },
  { id: 'payments', label: 'Payments', icon: CircleDollarSign },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'countries', label: 'Countries', icon: Globe2 },
  { id: 'languages', label: 'Languages', icon: Languages },
  { id: 'audit', label: 'Audit Log', icon: Activity },
  { id: 'reports', label: 'Reports', icon: FileDown }
];

const fallbackImage = 'https://images.unsplash.com/photo-1530789253388-582c481c54b0?auto=format&fit=crop&w=600&q=80';
const bookingNetAmount = (booking) => {
  if (booking?.paymentStatus === 'demo_paid') return Number(booking.totalPrice || 0);
  if (booking?.paymentStatus === 'partially_refunded') {
    return Math.max(0, Number(booking.totalPrice || 0) - Number(booking.cancellation?.refundAmount || 0));
  }
  return 0;
};
const previousMonthValue = () => {
  const date = new Date();
  date.setDate(1);
  date.setMonth(date.getMonth() - 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
};

export default function AdminDashboard() {
  const { API, authHeader } = useAuth();
  const [activeSection, setActiveSection] = useState('dashboard');
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [stats, setStats] = useState({});
  const [analytics, setAnalytics] = useState([]);
  const [users, setUsers] = useState([]);
  const [pendingGuides, setPendingGuides] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [tours, setTours] = useState([]);
  const [reviews, setReviews] = useState({ touristToGuide: [], guideToTourist: [] });
  const [schedules, setSchedules] = useState({ futureSchedules: [], bookingHistory: [], calendarArchive: [] });
  const [auditLogs, setAuditLogs] = useState([]);
  const [messages, setMessages] = useState([]);
  const [toast, setToast] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [reportMonth, setReportMonth] = useState(previousMonthValue());
  const [reportGuide, setReportGuide] = useState('');
  const [monthlyReport, setMonthlyReport] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportDayFilter, setReportDayFilter] = useState('all');

  const getImage = (image) => {
    if (!image) return fallbackImage;
    if (image.startsWith('http') || image.startsWith('data:')) return image;
    try {
      return `${new URL(API).origin}${image.startsWith('/') ? image : `/${image}`}`;
    } catch {
      return image;
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [s, a, u, p, b, r, t, sch, logs] = await Promise.all([
        axios.get(`${API}/admin/stats`, authHeader()),
        axios.get(`${API}/admin/analytics/monthly`, authHeader()),
        axios.get(`${API}/admin/users`, authHeader()),
        axios.get(`${API}/admin/guides/pending`, authHeader()),
        axios.get(`${API}/admin/bookings`, authHeader()),
        axios.get(`${API}/admin/reviews`, authHeader()),
        axios.get(`${API}/admin/tours`, authHeader()),
        axios.get(`${API}/admin/guide-schedules`, authHeader()),
        axios.get(`${API}/admin/audit-logs`, authHeader())
      ]);
      setStats(s.data);
      setAnalytics(a.data);
      setUsers(u.data);
      setPendingGuides(p.data);
      setBookings(b.data);
      setReviews(r.data);
      setTours(t.data);
      setSchedules(sch.data || { futureSchedules: [], bookingHistory: [], calendarArchive: [] });
      setAuditLogs(logs.data || []);
      axios
        .get(`${API}/contact`, authHeader())
        .then((m) => setMessages(Array.isArray(m.data) ? m.data : []))
        .catch(() => setMessages([]));
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not load admin data.');
    } finally {
      setLoading(false);
    }
  }, [API]);

  useEffect(() => {
    load();
  }, [load]);

  const flash = (message, type = 'success') => {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 3200);
  };
  const run = async (request, success) => {
    try {
      await request();
      flash(success);
      await load();
    } catch (e) {
      flash(e.response?.data?.message || 'Action failed.', 'error');
    }
  };
  const updateMessageStatus = async (id, status) => {
    try {
      const { data } = await axios.put(`${API}/contact/${id}/status`, { status }, authHeader());
      setMessages((list) => list.map((m) => (m._id === id ? data : m)));
      flash('Message status updated.');
    } catch (e) {
      flash(e.response?.data?.message || 'Could not update message.', 'error');
    }
  };
  const approve = (id) =>
    run(() => axios.put(`${API}/admin/guides/${id}/approve`, {}, authHeader()), 'Guide approved.');
  const reject = (id) =>
    setDialog({
      kind: 'guideReject',
      id,
      title: 'Reject guide application',
      message: 'The guide will not be able to publish experiences.',
      requireReason: false
    });
  const changeUserStatus = (user, status) =>
    setDialog({
      kind: 'userStatus',
      id: user._id,
      status,
      title: status === 'active' ? 'Reactivate account' : `${status === 'banned' ? 'Ban' : 'Suspend'} account`,
      message: `${user.name} · ${user.email}`,
      requireReason: status !== 'active'
    });
  const removeReview = (id) =>
    setDialog({
      kind: 'reviewDelete',
      id,
      title: 'Remove this review?',
      message: 'This moderation action will be recorded in the audit log.'
    });
  const removeTour = (id) =>
    setDialog({
      kind: 'tourDelete',
      id,
      title: 'Delete this tour?',
      message: 'Deletion is only allowed when the tour has no booking history.'
    });
  const moderateTour = (tour, approvalStatus) =>
    setDialog({
      kind: 'tourModeration',
      id: tour._id,
      approvalStatus,
      title: approvalStatus === 'approved' ? 'Approve this tour?' : 'Reject this tour?',
      message: tour.title,
      requireReason: approvalStatus === 'rejected'
    });
  const confirmDialog = async (reason) => {
    const d = dialog;
    if (!d) return;
    if (d.requireReason && String(reason || '').trim().length < 3) {
      flash('Please provide a short reason.', 'error');
      return;
    }
    setDialog(null);
    if (d.kind === 'guideReject')
      return run(
        () => axios.put(`${API}/admin/guides/${d.id}/reject`, {}, authHeader()),
        'Guide application rejected.'
      );
    if (d.kind === 'userStatus')
      return run(
        () => axios.put(`${API}/admin/users/${d.id}/status`, { status: d.status, reason }, authHeader()),
        d.status === 'active' ? 'Account reactivated.' : 'Account restriction saved.'
      );
    if (d.kind === 'reviewDelete')
      return run(() => axios.delete(`${API}/admin/reviews/${d.id}`, authHeader()), 'Review removed.');
    if (d.kind === 'tourDelete')
      return run(() => axios.delete(`${API}/admin/tours/${d.id}`, authHeader()), 'Tour deleted.');
    if (d.kind === 'tourModeration')
      return run(
        () =>
          axios.put(
            `${API}/admin/tours/${d.id}/moderation`,
            { approvalStatus: d.approvalStatus, rejectionReason: reason },
            authHeader()
          ),
        `Tour ${d.approvalStatus}.`
      );
  };

  const query = search.trim().toLowerCase();
  const touristUsers = useMemo(
    () => users.filter((u) => u.role === 'tourist' && [u.name, u.email].some((v) => v?.toLowerCase().includes(query))),
    [users, query]
  );
  const guideUsers = useMemo(
    () =>
      users.filter(
        (u) =>
          u.role === 'guide' &&
          [u.name, u.email, ...(u.languages || []), ...(u.cities || [])].some((v) => v?.toLowerCase().includes(query))
      ),
    [users, query]
  );
  const filteredTours = useMemo(
    () => tours.filter((t) => [t.title, t.city, t.guide?.name].some((v) => v?.toLowerCase().includes(query))),
    [tours, query]
  );
  const filteredBookings = useMemo(
    () =>
      bookings.filter((b) =>
        [b.ticketNumber, b.tour?.title, b.tourist?.name, b.guide?.name, b.status].some((v) =>
          v?.toLowerCase().includes(query)
        )
      ),
    [bookings, query]
  );

  const countryRows = useMemo(() => {
    const map = new Map();
    tours.forEach((tour) => {
      const country = tour.city?.split(',').pop()?.trim() || 'Not specified';
      const item = map.get(country) || { country, tours: 0, bookings: 0, revenue: 0 };
      item.tours += 1;
      map.set(country, item);
    });
    bookings.forEach((booking) => {
      const country = booking.tour?.city?.split(',').pop()?.trim() || 'Not specified';
      const item = map.get(country) || { country, tours: 0, bookings: 0, revenue: 0 };
      item.bookings += 1;
      item.revenue += bookingNetAmount(booking);
      map.set(country, item);
    });
    return [...map.values()].sort((a, b) => b.bookings - a.bookings);
  }, [tours, bookings]);

  const languageRows = useMemo(() => {
    const map = new Map();
    guideUsers.forEach((guide) =>
      (guide.languages || []).forEach((language) => map.set(language, (map.get(language) || 0) + 1))
    );
    return [...map.entries()].map(([language, guides]) => ({ language, guides })).sort((a, b) => b.guides - a.guides);
  }, [guideUsers]);

  const max = Math.max(1, ...analytics.flatMap((x) => [x.visitors, x.bookings]));
  const totalRevenue = bookings.reduce((sum, booking) => sum + bookingNetAmount(booking), 0);
  const paidBookings = bookings.filter((b) =>
    ['demo_paid', 'partially_refunded', 'refunded'].includes(b.paymentStatus)
  );
  const paidBookingCount = bookings.filter((b) =>
    ['demo_paid', 'partially_refunded', 'refunded'].includes(b.paymentStatus)
  ).length;
  const revenueBookingCount = bookings.filter((b) => bookingNetAmount(b) > 0).length;
  const activeLabel = sections.find((item) => item.id === activeSection)?.label || 'Dashboard';

  const changeSection = (id) => {
    setActiveSection(id);
    setSearch('');
    setMobileOpen(false);
  };

  const exportCsv = () => {
    const rows = [
      ['Ticket', 'Tour', 'Tourist', 'Guide', 'Status', 'Amount'],
      ...bookings.map((b) => [b.ticketNumber, b.tour?.title, b.tourist?.name, b.guide?.name, b.status, b.totalPrice])
    ];
    const csv = rows
      .map((row) => row.map((value) => `"${String(value ?? '').replaceAll('"', '""')}"`).join(','))
      .join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'TripStep-bookings.csv';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const loadMonthlyReport = useCallback(async () => {
    if (!reportMonth) return;
    setReportLoading(true);
    try {
      const params = new URLSearchParams({ month: reportMonth });
      if (reportGuide) params.set('guideId', reportGuide);
      const response = await axios.get(`${API}/admin/reports/monthly-guide?${params}`, authHeader());
      setMonthlyReport(response.data);
    } catch (requestError) {
      flash(requestError.response?.data?.message || 'Could not build the monthly report.', 'error');
      setMonthlyReport(null);
    } finally {
      setReportLoading(false);
    }
  }, [API, reportMonth, reportGuide]);

  useEffect(() => {
    if (activeSection === 'reports') loadMonthlyReport();
  }, [activeSection, loadMonthlyReport]);

  const downloadMonthlyReport = async () => {
    try {
      const params = new URLSearchParams({ month: reportMonth });
      if (reportGuide) params.set('guideId', reportGuide);
      const response = await axios.get(`${API}/admin/reports/monthly-guide.csv?${params}`, {
        ...authHeader(),
        responseType: 'blob'
      });
      const url = URL.createObjectURL(response.data);
      const anchor = document.createElement('a');
      anchor.href = url;
      const guideName = reportGuide
        ? guideUsers.find((g) => g._id === reportGuide)?.name?.replace(/[^a-z0-9]+/gi, '-') || 'guide'
        : 'all-guides';
      anchor.download = `TripStep-guide-work-report-${reportMonth}-${guideName}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (requestError) {
      flash(requestError.response?.data?.message || 'Report export failed.', 'error');
    }
  };

  const SearchBox = () => (
    <div className="adminSearch">
      <Search size={18} />
      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={`Search ${activeLabel.toLowerCase()}...`}
      />
      {search && (
        <button onClick={() => setSearch('')} aria-label="Clear search">
          <X size={16} />
        </button>
      )}
    </div>
  );

  const renderDashboard = () => (
    <>
      <div className="stats adminStats">
        {Object.entries(stats).map(([key, value], index) => (
          <motion.div
            className="statCard"
            key={key}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.03 }}
            whileHover={{ y: -5 }}
          >
            <b>{key.replace(/([A-Z])/g, ' $1')}</b>
            <h2>{key === 'demoRevenue' ? `$${Number(value).toLocaleString()}` : value}</h2>
          </motion.div>
        ))}
      </div>
      <section className="analyticsPanel">
        <h3>
          <BarChart3 /> Monthly visitors and bookings
        </h3>
        <div className="barChart">
          {analytics.map((row) => (
            <div className="barGroup" key={row.label}>
              <div className="barPair">
                <motion.i
                  className="visitorBar"
                  initial={{ height: 0 }}
                  animate={{ height: `${Math.max(4, (row.visitors / max) * 170)}px` }}
                />
                <motion.i
                  className="bookingBar"
                  initial={{ height: 0 }}
                  animate={{ height: `${Math.max(4, (row.bookings / max) * 170)}px` }}
                />
              </div>
              <small>{row.label}</small>
            </div>
          ))}
        </div>
        <div className="chartLegend">
          <span>
            <i className="visitorDot" />
            Visitors
          </span>
          <span>
            <i className="bookingDot" />
            Bookings
          </span>
        </div>
      </section>
      <section className="adminPanel">
        <h3>Latest booking activity</h3>
        {bookings.slice(0, 6).map((b) => (
          <div className="listRow" key={b._id}>
            <span>
              <b>{b.tour?.title}</b> · {b.tourist?.name} · ${b.totalPrice}
            </span>
            <em className={`status ${b.status}`}>{b.status}</em>
          </div>
        ))}
      </section>
    </>
  );

  const renderContent = () => {
    if (activeSection === 'dashboard') return renderDashboard();
    if (activeSection === 'tourists')
      return (
        <>
          <SearchBox />
          <div className="adminTable">
            <div className="adminTableHead">
              <span>Name</span>
              <span>Email</span>
              <span>Bookings</span>
              <span>Rating</span>
              <span>Action</span>
            </div>
            {touristUsers.map((user) => (
              <div className="adminTableRow" key={user._id}>
                <span>
                  <b>{user.name}</b>
                </span>
                <span>{user.email}</span>
                <span>{bookings.filter((b) => b.tourist?._id === user._id).length}</span>
                <span>⭐ {user.touristRating || 0}</span>
                <span>
                  <div className="adminRowActions">
                    <em className={`status ${user.accountStatus || 'active'}`}>{user.accountStatus || 'active'}</em>
                    {user.accountStatus === 'suspended' ? (
                      <button className="approve mini" onClick={() => changeUserStatus(user, 'active')}>
                        Reactivate
                      </button>
                    ) : (
                      <button className="reject mini" onClick={() => changeUserStatus(user, 'suspended')}>
                        <ShieldAlert size={15} />
                        Suspend
                      </button>
                    )}
                  </div>
                </span>
              </div>
            ))}
          </div>
        </>
      );
    if (activeSection === 'guides')
      return (
        <>
          <SearchBox />
          {pendingGuides.length > 0 && (
            <section className="adminPanel">
              <h3>Pending approvals</h3>
              <div className="requestGrid">
                {pendingGuides.map((g) => (
                  <article className="requestCard" key={g._id}>
                    <img src={getImage(g.image)} alt={g.name} />
                    <div>
                      <h3>{g.name}</h3>
                      <p>{g.bio || 'No bio yet.'}</p>
                      <p>
                        <b>Languages:</b> {g.languages?.join(', ') || 'Not set'}
                      </p>
                      <div className="row">
                        <button className="approve" onClick={() => approve(g._id)}>
                          <CheckCircle2 size={17} />
                          Approve
                        </button>
                        <button className="reject" onClick={() => reject(g._id)}>
                          <XCircle size={17} />
                          Reject
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}
          <div className="adminCardGrid">
            {guideUsers.map((g) => (
              <article className="adminPersonCard" key={g._id}>
                <img src={getImage(g.image)} alt={g.name} />
                <div>
                  <h3>{g.name}</h3>
                  <p>{g.email}</p>
                  <p>{g.languages?.join(', ') || 'Languages not set'}</p>
                  <p>
                    ⭐ {g.rating || 0} ({g.reviewCount || 0})
                  </p>
                  <em className={`status ${g.approvalStatus}`}>{g.approvalStatus}</em>
                </div>
                <div className="adminRowActions">
                  <em className={`status ${g.accountStatus || 'active'}`}>{g.accountStatus || 'active'}</em>
                  {g.accountStatus === 'suspended' ? (
                    <button className="approve mini" onClick={() => changeUserStatus(g, 'active')}>
                      Reactivate
                    </button>
                  ) : (
                    <button className="reject mini" onClick={() => changeUserStatus(g, 'suspended')}>
                      Suspend
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </>
      );
    if (activeSection === 'tours')
      return (
        <>
          <SearchBox />
          <div className="adminCardGrid">
            {filteredTours.map((t) => (
              <article className="adminTourCard" key={t._id}>
                <img src={getImage(t.image)} alt={t.title} />
                <div>
                  <span className="pill">
                    <MapIcon size={14} />
                    {t.city}
                  </span>
                  <h3>{t.title}</h3>
                  <p>{t.guide?.name || 'No guide'}</p>
                  <b>
                    ${t.price} · {t.duration}
                  </b>
                </div>
                <div className="adminTourActions">
                  <em className={`status ${t.approvalStatus || 'approved'}`}>{t.approvalStatus || 'approved'}</em>
                  {t.approvalStatus !== 'approved' && (
                    <button className="approve mini" onClick={() => moderateTour(t, 'approved')}>
                      Approve
                    </button>
                  )}
                  <button className="reject mini" onClick={() => moderateTour(t, 'rejected')}>
                    Reject
                  </button>
                  <button className="dangerIcon" onClick={() => removeTour(t._id)}>
                    <Trash2 size={17} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </>
      );
    if (activeSection === 'bookings')
      return (
        <>
          <SearchBox />
          <div className="adminBookingGrid">
            {filteredBookings.map((b) => (
              <article className="card" key={b._id}>
                <span className="eyebrow dark">{b.ticketNumber}</span>
                <h3>{b.tour?.title}</h3>
                <p>Tourist: {b.tourist?.name}</p>
                <p>Guide: {b.guide?.name}</p>
                <p>
                  {new Date(b.startDate).toLocaleDateString()} ·{' '}
                  {b.confirmedMeetingTime || b.guideProposedMeetingTime || b.requestedMeetingTime || b.startTime}
                </p>
                <p>
                  ${b.totalPrice} · {b.paymentStatus}
                </p>
                <em className={`status ${b.status}`}>{b.status}</em>
              </article>
            ))}
          </div>
        </>
      );

    if (activeSection === 'schedules')
      return (
        <>
          <section className="adminPanel">
            <h3>
              <CalendarDays /> Current two-month guide calendars
            </h3>
            <p className="muted">
              Only future dates remain bookable. Previous dates are preserved below as booking history for
              administration.
            </p>
          </section>
          <div className="adminCardGrid">
            {schedules.futureSchedules.map((row) => (
              <article className="card" key={row.tourId}>
                <span className="eyebrow dark">{row.guide?.name || 'Guide'}</span>
                <h3>{row.tourTitle}</h3>
                <p>
                  {row.city} · {row.durationDays || 1} day(s) · meeting starts{' '}
                  {row.availableFrom || row.startTime || '09:00'}–{row.availableUntil || '18:00'}
                </p>
                <div className="scheduleDateChips">
                  {(row.openDates || []).length ? (
                    row.openDates.map((d) => <span key={d}>{new Date(d).toLocaleDateString()}</span>)
                  ) : (
                    <small>No future dates opened</small>
                  )}
                </div>
              </article>
            ))}
          </div>
          <section className="adminPanel">
            <h3>Monthly calendar archive</h3>
            <p className="muted">Includes both booked and not-booked dates that guides had opened.</p>
            <div className="archiveDayGrid">
              {(schedules.calendarArchive || []).map((row) => (
                <div className={`archiveDay ${row.status}`} key={`${row.tourId}-${row.date}`}>
                  <b>{new Date(`${row.date}T00:00:00`).toLocaleDateString()}</b>
                  <span>
                    {row.guide?.name} · {row.tourTitle}
                  </span>
                  <em>{row.status === 'booked' ? `${row.bookings} booking(s)` : 'Not booked'}</em>
                </div>
              ))}
            </div>
          </section>
          <section className="adminPanel">
            <h3>Archived booked trips</h3>
            <div className="adminBookingGrid">
              {schedules.bookingHistory.map((b) => (
                <article className="card" key={b._id}>
                  <b>
                    {b.guide?.name} · {b.tour?.title}
                  </b>
                  <p>
                    {new Date(b.startDate).toLocaleDateString()} ·{' '}
                    {b.confirmedMeetingTime || b.requestedMeetingTime || b.startTime}
                  </p>
                  <p>
                    {b.tourist?.name} · {b.travelers} traveler(s)
                  </p>
                  <em className={`status ${b.status}`}>{b.status}</em>
                </article>
              ))}
            </div>
          </section>
        </>
      );
    if (activeSection === 'reviews')
      return (
        <div className="reviewAdminGrid">
          {reviews.touristToGuide.map((r) => (
            <article className="card" key={r._id}>
              <b>
                {r.tourist?.name} → {r.guide?.name}
              </b>
              <p>
                {'★'.repeat(r.rating)} · {r.tour?.title}
              </p>
              <p>{r.comment || 'No comment'}</p>
              {r.photos?.length > 0 && (
                <div className="reviewPhotos">
                  {r.photos.map((x, i) => (
                    <img key={i} src={getImage(x)} alt="Review" />
                  ))}
                </div>
              )}
              <button className="reject" onClick={() => removeReview(r._id)}>
                Delete review
              </button>
            </article>
          ))}
          {reviews.guideToTourist.map((r) => (
            <article className="card" key={r._id}>
              <b>
                {r.guide?.name} → {r.tourist?.name}
              </b>
              <p>{'★'.repeat(r.guideRatingForTourist.rating)}</p>
              <p>{r.guideRatingForTourist.comment || 'No comment'}</p>
              {r.guideRatingForTourist.photos?.length > 0 && (
                <div className="reviewPhotos">
                  {r.guideRatingForTourist.photos.map((x, i) => (
                    <img key={i} src={getImage(x)} alt="Review" />
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      );
    if (activeSection === 'discounts') return <AdminDiscounts tours={tours} />;
    if (activeSection === 'comments') return <AdminComments />;
    if (activeSection === 'faq') return <AdminFaq />;
    if (activeSection === 'payments')
      return (
        <>
          <div className="stats">
            <div className="statCard">
              <b>Total demo revenue</b>
              <h2>${totalRevenue.toLocaleString()}</h2>
            </div>
            <div className="statCard">
              <b>Paid bookings</b>
              <h2>{paidBookingCount}</h2>
            </div>
            <div className="statCard">
              <b>Discounts given</b>
              <h2>
                ${paidBookings.reduce((sum, b) => sum + Number(b.pricing?.discountTotal || 0), 0).toLocaleString()}
              </h2>
            </div>
            <div className="statCard">
              <b>Average net booking</b>
              <h2>${revenueBookingCount ? Math.round(totalRevenue / revenueBookingCount) : 0}</h2>
            </div>
          </div>
          <div className="adminTable">
            <div className="adminTableHead">
              <span>Ticket</span>
              <span>Tourist</span>
              <span>Guide</span>
              <span>Paid</span>
              <span>Status</span>
            </div>
            {paidBookings.length === 0 && <p className="muted">No paid bookings yet.</p>}
            {paidBookings.map((b) => (
              <div className="adminTableRow" key={b._id}>
                <span>
                  {b.ticketNumber}
                  <small className="block">{b.tour?.title}</small>
                </span>
                <span>{b.tourist?.name}</span>
                <span>{b.guide?.name}</span>
                <span>
                  ${Number(b.totalPrice || 0).toLocaleString()}
                  {Number(b.pricing?.discountTotal || 0) > 0 && (
                    <small className="block">−${b.pricing.discountTotal} discount</small>
                  )}
                </span>
                <span>
                  <em className={`status ${b.paymentStatus}`}>{b.paymentStatus}</em>
                </span>
              </div>
            ))}
          </div>
        </>
      );
    if (activeSection === 'analytics') return renderDashboard();
    if (activeSection === 'countries')
      return (
        <div className="adminCardGrid">
          {countryRows.map((row) => (
            <article className="statCard" key={row.country}>
              <Globe2 />
              <h3>{row.country}</h3>
              <p>
                {row.tours} tours · {row.bookings} bookings
              </p>
              <b>${row.revenue.toLocaleString()}</b>
            </article>
          ))}
        </div>
      );
    if (activeSection === 'languages')
      return (
        <div className="adminCardGrid">
          {languageRows.map((row) => (
            <article className="statCard" key={row.language}>
              <Languages />
              <h3>{row.language}</h3>
              <p>{row.guides} guides</p>
            </article>
          ))}
        </div>
      );
    if (activeSection === 'messages')
      return (
        <section className="adminPanel">
          <h3>
            <MessageSquareText /> Contact messages
          </h3>
          <p className="muted">Messages sent from the public contact page.</p>
          <div className="contactMessageList">
            {messages.length ? (
              messages.map((m) => (
                <article key={m._id} className={`contactMessage ${m.status}`}>
                  <div className="contactMessageHead">
                    <div>
                      <b>{m.subject}</b>
                      <small>
                        {m.name} ·{' '}
                        <a href={`mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.subject}`)}`}>{m.email}</a> ·{' '}
                        {new Date(m.createdAt).toLocaleString()}
                      </small>
                    </div>
                    <select
                      aria-label="Message status"
                      value={m.status}
                      onChange={(e) => updateMessageStatus(m._id, e.target.value)}
                    >
                      <option value="new">New</option>
                      <option value="in_progress">In progress</option>
                      <option value="resolved">Resolved</option>
                    </select>
                  </div>
                  <p>{m.message}</p>
                </article>
              ))
            ) : (
              <p className="muted">No messages yet.</p>
            )}
          </div>
        </section>
      );
    if (activeSection === 'audit')
      return (
        <section className="adminPanel">
          <h3>
            <Activity /> Admin audit log
          </h3>
          <p className="muted">Sensitive moderation actions are recorded for accountability.</p>
          <div className="auditList">
            {auditLogs.length ? (
              auditLogs.map((log) => (
                <article key={log._id}>
                  <div className="auditIcon">
                    <Activity size={17} />
                  </div>
                  <div>
                    <b>{log.action?.replaceAll('_', ' ')}</b>
                    <p>{log.summary || log.targetType}</p>
                    <small>
                      {log.actor?.name || 'Admin'} · {new Date(log.createdAt).toLocaleString()}
                    </small>
                  </div>
                </article>
              ))
            ) : (
              <p className="muted">No administrative actions recorded yet.</p>
            )}
          </div>
        </section>
      );
    if (activeSection === 'reports')
      return (
        <div className="monthlyReportWorkspace">
          <section className="adminPanel monthlyReportHeader">
            <div>
              <span className="eyebrow dark">MONTHLY GUIDE WORK FILE</span>
              <h3>Guide activity archive</h3>
              <p className="muted">
                Choose a month and optionally one guide. TripStep reports every opened date, booked day, unbooked day,
                travelers, booking status, and paid demo revenue.
              </p>
            </div>
            <div className="reportFilters">
              <label>
                Month
                <input
                  type="month"
                  value={reportMonth}
                  onChange={(e) => setReportMonth(e.target.value)}
                  max={new Date().toISOString().slice(0, 7)}
                />
              </label>
              <label>
                Guide
                <select value={reportGuide} onChange={(e) => setReportGuide(e.target.value)}>
                  <option value="">All guides</option>
                  {guideUsers.map((g) => (
                    <option value={g._id} key={g._id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </label>
              <button className="goldBtn" disabled={!reportMonth || reportLoading} onClick={downloadMonthlyReport}>
                <FileDown size={18} />
                Export monthly file
              </button>
              <button className="ghostBtn" onClick={exportCsv}>
                <FileDown size={16} />
                Bookings CSV
              </button>
            </div>
          </section>
          {reportLoading ? (
            <div className="adminLoading">Building monthly guide report...</div>
          ) : (
            monthlyReport && (
              <>
                <div className="stats adminStats reportStats">
                  <div className="statCard">
                    <b>Opened days</b>
                    <h2>{monthlyReport.totals?.openedDays || 0}</h2>
                    <small>Dates offered by guides</small>
                  </div>
                  <div className="statCard">
                    <b>Booked days</b>
                    <h2>{monthlyReport.totals?.bookedDays || 0}</h2>
                    <small>{monthlyReport.totals?.utilizationPercent || 0}% utilization</small>
                  </div>
                  <div className="statCard">
                    <b>Not booked</b>
                    <h2>{monthlyReport.totals?.notBookedDays || 0}</h2>
                    <small>Opened dates with no active booking</small>
                  </div>
                  <div className="statCard">
                    <b>Travelers</b>
                    <h2>{monthlyReport.totals?.travelers || 0}</h2>
                    <small>{monthlyReport.totals?.totalBookings || 0} booking records</small>
                  </div>
                  <div className="statCard">
                    <b>Paid demo revenue</b>
                    <h2>${Number(monthlyReport.totals?.paidRevenue || 0).toLocaleString()}</h2>
                    <small>For the selected month</small>
                  </div>
                </div>
                <section className="adminPanel">
                  <div className="reportSectionTitle">
                    <div>
                      <h3>Guide performance</h3>
                      <p className="muted">One row per guide for {monthlyReport.month}.</p>
                    </div>
                  </div>
                  <div className="reportTable reportGuideTable">
                    <div className="reportTableHead">
                      <span>Guide</span>
                      <span>Opened</span>
                      <span>Booked</span>
                      <span>Unbooked</span>
                      <span>Bookings</span>
                      <span>Travelers</span>
                      <span>Revenue</span>
                      <span>Use %</span>
                    </div>
                    {(monthlyReport.guides || []).map((row) => (
                      <div className="reportTableRow" key={row.guideId}>
                        <span>
                          <b>{row.guideName}</b>
                          <small>{row.email}</small>
                        </span>
                        <span>{row.openedDays}</span>
                        <span className="reportGood">{row.bookedDays}</span>
                        <span className="reportWarn">{row.notBookedDays}</span>
                        <span>{row.totalBookings}</span>
                        <span>{row.travelers}</span>
                        <span>${Number(row.paidRevenue || 0).toLocaleString()}</span>
                        <span>
                          <b>{row.utilizationPercent}%</b>
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
                <section className="adminPanel">
                  <div className="reportSectionTitle">
                    <div>
                      <h3>Day-by-day archive</h3>
                      <p className="muted">
                        Historical calendar evidence is kept even after a guide edits future availability.
                      </p>
                    </div>
                    <div className="reportFilters">
                      <label>
                        Show
                        <select value={reportDayFilter} onChange={(e) => setReportDayFilter(e.target.value)}>
                          <option value="all">All days</option>
                          <option value="booked">Booked</option>
                          <option value="not_booked">Open, not booked</option>
                          <option value="closed">Closed</option>
                        </select>
                      </label>
                      <span className="reportCount">
                        {
                          (monthlyReport.days || []).filter(
                            (d) => reportDayFilter === 'all' || d.status === reportDayFilter
                          ).length
                        }{' '}
                        recorded day(s)
                      </span>
                    </div>
                  </div>
                  {(monthlyReport.days || []).filter((d) => reportDayFilter === 'all' || d.status === reportDayFilter)
                    .length ? (
                    <div className="reportDayGrid">
                      {monthlyReport.days
                        .filter((d) => reportDayFilter === 'all' || d.status === reportDayFilter)
                        .map((row) => (
                          <article
                            className={`reportDayCard ${row.status}`}
                            key={`${row.guideId}-${row.tourId}-${row.date}`}
                          >
                            <div>
                              <span className={`reportStatus ${row.status}`}>{row.status.replace('_', ' ')}</span>
                              <b>
                                {new Date(`${row.date}T00:00:00`).toLocaleDateString('en', {
                                  weekday: 'short',
                                  day: 'numeric',
                                  month: 'short'
                                })}
                              </b>
                            </div>
                            <h4>{row.tourTitle}</h4>
                            <p>
                              {row.guideName} · {row.city}
                            </p>
                            <div className="reportDayMeta">
                              <span>{row.bookingCount} booking(s)</span>
                              <span>{row.travelers} traveler(s)</span>
                              <span>${Number(row.paidRevenue || 0).toLocaleString()}</span>
                            </div>
                            {row.bookingStatuses?.length > 0 && <small>{row.bookingStatuses.join(' · ')}</small>}
                            {row.bookings?.length > 0 && (
                              <ul className="reportDayBookings">
                                {row.bookings.map((b) => (
                                  <li key={b.id} className={b.active ? 'active' : 'inactive'}>
                                    <b>{b.touristName}</b>
                                    {b.touristEmail && <small> · {b.touristEmail}</small>}
                                    <br />
                                    <small>
                                      {b.ticketNumber} · {b.status.replace('_', ' ')} · {b.travelers} traveler(s) ·{' '}
                                      {b.meetingTime} · ${Number(b.totalPrice || 0).toLocaleString()}
                                    </small>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </article>
                        ))}
                    </div>
                  ) : (
                    <div className="reportNoData">
                      <CalendarDays />
                      <b>No calendar activity for this selection</b>
                      <span>There were no opened tour dates or booking records in this month.</span>
                    </div>
                  )}
                </section>
              </>
            )
          )}
        </div>
      );
    return renderDashboard();
  };

  return (
    <main className="adminLayout">
      {toast && <div className={`adminToast ${toast.type}`}>{toast.message}</div>}
      {dialog && <AdminActionDialog dialog={dialog} onClose={() => setDialog(null)} onConfirm={confirmDialog} />}
      <button className="adminMobileMenu" onClick={() => setMobileOpen(true)}>
        <Menu />
      </button>
      <AnimatePresence>
        {mobileOpen && (
          <motion.button
            className="adminSidebarBackdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
          />
        )}
      </AnimatePresence>
      <aside className={`adminSidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobileOpen' : ''}`}>
        <div className="adminSidebarBrand">
          <div className="adminBrandMark">TS</div>
          {!collapsed && (
            <div>
              <b>TripStep</b>
              <small>Admin Center</small>
            </div>
          )}
          <button className="adminMobileClose" onClick={() => setMobileOpen(false)}>
            <X />
          </button>
        </div>
        <nav>
          {sections.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={activeSection === id ? 'active' : ''}
              onClick={() => changeSection(id)}
              title={label}
            >
              <Icon size={20} />
              {!collapsed && <span>{label}</span>}
              {id === 'guides' && pendingGuides.length > 0 && <em>{pendingGuides.length}</em>}
              {id === 'messages' && messages.some((m) => m.status === 'new') && (
                <em>{messages.filter((m) => m.status === 'new').length}</em>
              )}
            </button>
          ))}
        </nav>
        <button className="adminCollapse" onClick={() => setCollapsed((value) => !value)}>
          {collapsed ? (
            <ChevronRight />
          ) : (
            <>
              <ChevronLeft />
              <span>Collapse menu</span>
            </>
          )}
        </button>
      </aside>
      <section className="adminWorkspace">
        <header className="adminTopbar">
          <div>
            <span className="eyebrow dark">Control Center</span>
            <h1>{activeLabel}</h1>
          </div>
          <button className="ghostBtn" onClick={load}>
            Refresh
          </button>
        </header>
        {error && <p className="error">{error}</p>}
        {loading ? (
          <div className="adminLoading">Loading dashboard...</div>
        ) : (
          <motion.div key={activeSection} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
            {renderContent()}
          </motion.div>
        )}
      </section>
    </main>
  );
}

function AdminActionDialog({ dialog, onClose, onConfirm }) {
  const [reason, setReason] = useState('');
  return (
    <div
      className="adminDialogBackdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section className="adminActionDialog" role="dialog" aria-modal="true" aria-labelledby="admin-dialog-title">
        <div className="dialogDangerMark">
          <ShieldAlert />
        </div>
        <h2 id="admin-dialog-title">{dialog.title}</h2>
        <p>{dialog.message}</p>
        {dialog.requireReason && (
          <label>
            Reason
            <textarea
              autoFocus
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Write a clear moderation reason…"
              maxLength={500}
            />
          </label>
        )}
        <div className="dialogActions">
          <button className="ghostBtn" onClick={onClose}>
            Cancel
          </button>
          <button className="goldBtn" onClick={() => onConfirm(reason)}>
            Confirm action
          </button>
        </div>
      </section>
    </div>
  );
}
