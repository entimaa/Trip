import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { motion } from 'framer-motion';
import {
  BadgeCheck,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Languages,
  MapPin,
  PlayCircle,
  Plane,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Users,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import FavoriteButton from '../components/FavoriteButton';
import PriceTag from '../components/PriceTag';
import SaleHero from '../components/SaleHero';
import PopularityBadge from '../components/PopularityBadge';
import PriceBreakdown from '../components/PriceBreakdown';
import { usePricing } from '../context/PricingContext';
import { FALLBACK_IMAGE as fallback, assetUrl, isVerifiedGuide } from '../utils/assets';

const SORTS = {
  recommended: 'Recommended',
  rating: 'Top rated',
  priceAsc: 'Price: low to high',
  priceDesc: 'Price: high to low',
  newest: 'Newest'
};
const pad = (n) => String(n).padStart(2, '0');
const localKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const validTime = (value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value || ''));
const timeMinutes = (value) => {
  if (!validTime(value)) return null;
  const [h, m] = value.split(':').map(Number);
  return h * 60 + m;
};
const minutesToTime = (value) => `${pad(Math.floor(value / 60))}:${pad(value % 60)}`;

function BookingCalendar({ dates, windowStart, windowEnd, value, onChange }) {
  const infoMap = useMemo(() => new Map((dates || []).map((item) => [item.date, item])), [dates]);
  const startDate = useMemo(() => new Date(`${windowStart || localKey(new Date())}T00:00:00`), [windowStart]);
  const endDate = useMemo(() => {
    if (windowEnd) return new Date(`${windowEnd}T00:00:00`);
    const fallbackEnd = new Date();
    fallbackEnd.setDate(fallbackEnd.getDate() + 60);
    return fallbackEnd;
  }, [windowEnd]);
  const months = useMemo(() => {
    const result = [];
    const cursor = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
    const last = new Date(endDate.getFullYear(), endDate.getMonth(), 1);
    while (cursor <= last) {
      result.push(`${cursor.getFullYear()}-${pad(cursor.getMonth() + 1)}`);
      cursor.setMonth(cursor.getMonth() + 1);
    }
    return result;
  }, [startDate, endDate]);
  const [activeMonth, setActiveMonth] = useState('');
  useEffect(() => {
    const selectedMonth = value?.slice(0, 7);
    if (selectedMonth && months.includes(selectedMonth)) setActiveMonth(selectedMonth);
    else if (!activeMonth || !months.includes(activeMonth)) setActiveMonth(months[0] || '');
  }, [months, value, activeMonth]);
  const activeIndex = Math.max(0, months.indexOf(activeMonth));
  const goMonth = (direction) => {
    const next = activeIndex + direction;
    if (next >= 0 && next < months.length) setActiveMonth(months[next]);
  };
  const [year, month] = (activeMonth || '1970-01').split('-').map(Number);
  const firstWeekday = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();
  const monthDays = Array.from({ length: daysInMonth }, (_, i) => {
    const date = new Date(year, month - 1, i + 1);
    const key = localKey(date);
    return { date, key, info: infoMap.get(key), insideWindow: date >= startDate && date <= endDate };
  });
  const selectedInfo = value ? infoMap.get(value) : null;
  const bookableCount = monthDays.filter(
    ({ info, insideWindow }) => insideWindow && info?.status === 'available'
  ).length;
  const activeMonthDate = activeMonth ? new Date(`${activeMonth}-01T00:00:00`) : null;
  return (
    <section className="departurePicker practicalCalendar fullMonthCalendar">
      <div className="departureHead">
        <div>
          <span className="eyebrow dark">60-DAY LIVE CALENDAR</span>
          <h3>Choose your departure</h3>
          <p>Accepted departures are locked. Your own pending request is also disabled to prevent duplicates.</p>
        </div>
        <CalendarDays />
      </div>
      <div className="calendarMonthNav" aria-label="Calendar month navigation">
        <button type="button" className="calendarArrow" onClick={() => goMonth(-1)} disabled={activeIndex <= 0}>
          <ChevronLeft />
        </button>
        <div className="calendarCurrentMonth">
          <b>{activeMonthDate?.toLocaleDateString('en', { month: 'long' })}</b>
          <span>{activeMonthDate?.getFullYear()}</span>
        </div>
        <button
          type="button"
          className="calendarArrow"
          onClick={() => goMonth(1)}
          disabled={activeIndex >= months.length - 1}
        >
          <ChevronRight />
        </button>
      </div>
      <div className="calendarMonthTabs" role="tablist">
        {months.map((monthKey) => {
          const d = new Date(`${monthKey}-01T00:00:00`);
          return (
            <button
              type="button"
              role="tab"
              aria-selected={activeMonth === monthKey}
              className={activeMonth === monthKey ? 'active' : ''}
              key={monthKey}
              onClick={() => setActiveMonth(monthKey)}
            >
              <b>{d.toLocaleDateString('en', { month: 'long' })}</b>
              <span>{d.getFullYear()}</span>
            </button>
          );
        })}
      </div>
      <div className="calendarStatusBar">
        <span>
          <i className="available" /> Available
        </span>
        <span>
          <i className="requested" /> Request sent
        </span>
        <span>
          <i className="sold" /> Booked
        </span>
        <span>
          <i className="closed" /> Closed
        </span>
        <b>
          {bookableCount} available date{bookableCount === 1 ? '' : 's'} this month
        </b>
      </div>
      <div className="monthCalendarWeek">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>
      <div className="monthCalendarGrid">
        {Array.from({ length: firstWeekday }, (_, i) => (
          <i key={`blank-${i}`} />
        ))}
        {monthDays.map(({ date, key, info, insideWindow }) => {
          const booked = info?.status === 'booked',
            requested = info?.status === 'requested',
            available = info?.status === 'available',
            closed = !insideWindow || !info,
            disabled = closed || booked || requested;
          return (
            <button
              type="button"
              key={key}
              disabled={disabled}
              className={`monthDay ${value === key ? 'selected' : ''} ${available ? 'available' : ''} ${booked ? 'soldOut booked' : ''} ${requested ? 'requested' : ''} ${closed ? 'closed' : ''}`}
              onClick={() => !disabled && onChange(key)}
            >
              <span>{date.getDate()}</span>
              <small>{requested ? 'Request sent' : booked ? 'BOOKED 🔒' : available ? 'Available' : 'Closed'}</small>
            </button>
          );
        })}
      </div>
      {selectedInfo?.status === 'available' && (
        <div className="selectedDeparture">
          <div className="selectedCheck">✓</div>
          <div>
            <small>YOUR DEPARTURE</small>
            <b>
              {new Date(`${value}T00:00:00`).toLocaleDateString('en', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric'
              })}
            </b>
            <span>Now choose arrival details, meeting point and time.</span>
          </div>
          <button type="button" onClick={() => onChange('')}>
            Change date
          </button>
        </div>
      )}
    </section>
  );
}

export default function Tours() {
  const { API, user, authHeader } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true),
    [city, setCity] = useState(''),
    [language, setLanguage] = useState(''),
    [maxPrice, setMaxPrice] = useState(''),
    [sort, setSort] = useState('recommended');
  const [tours, setTours] = useState([]),
    [search, setSearch] = useState(''),
    [selected, setSelected] = useState(null),
    [availability, setAvailability] = useState(null),
    [date, setDate] = useState(''),
    [travelers, setTravelers] = useState(1),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(''),
    [error, setError] = useState(''),
    [reviews, setReviews] = useState([]);
  const [arrivalMode, setArrivalMode] = useState('city'),
    [flightNumber, setFlightNumber] = useState(''),
    [arrivalAirport, setArrivalAirport] = useState(''),
    [landingDate, setLandingDate] = useState(''),
    [landingTime, setLandingTime] = useState(''),
    [meetingPointId, setMeetingPointId] = useState(''),
    [requestedMeetingTime, setRequestedMeetingTime] = useState(''),
    [meetingNotes, setMeetingNotes] = useState('');

  useEffect(() => {
    axios
      .get(`${API}/tours`)
      .then((r) => setTours(Array.isArray(r.data) ? r.data : []))
      .catch(() => setTours([]))
      .finally(() => setLoading(false));
  }, [API]);
  useEffect(() => {
    if (!selected?._id || user?.role !== 'tourist') return undefined;
    let active = true;
    const refresh = async () => {
      try {
        const r = await axios.get(`${API}/bookings/availability/${selected._id}`, authHeader());
        if (!active) return;
        setAvailability(r.data);
        setDate((current) => {
          if (!current) return current;
          const fresh = (r.data?.dates || []).find((item) => item.date === current);
          return fresh?.status === 'available' ? current : '';
        });
      } catch {}
    };
    const timer = window.setInterval(refresh, 4000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [API, selected?._id, user?.role]);
  useEffect(() => {
    const id = searchParams.get('book');
    if (!id || !tours.length) return;
    const target = tours.find((x) => x._id === id);
    if (target) {
      open(target);
      setSearchParams({}, { replace: true });
    }
  }, [tours, searchParams]);

  const cities = useMemo(() => [...new Set(tours.map((t) => t.city).filter(Boolean))].sort(), [tours]);
  const languages = useMemo(
    () => [...new Set(tours.flatMap((t) => t.guide?.languages || []).filter(Boolean))].sort(),
    [tours]
  );
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = tours.filter(
      (t) =>
        (!q ||
          [t.title, t.city, t.description, t.guide?.name, ...(t.guide?.languages || [])]
            .join(' ')
            .toLowerCase()
            .includes(q)) &&
        (!city || t.city === city) &&
        (!language || (t.guide?.languages || []).includes(language)) &&
        (!maxPrice || Number(t.price || 0) <= Number(maxPrice))
    );
    const sorters = {
      rating: (a, b) => Number(b.guide?.rating || 0) - Number(a.guide?.rating || 0),
      priceAsc: (a, b) => Number(a.price || 0) - Number(b.price || 0),
      priceDesc: (a, b) => Number(b.price || 0) - Number(a.price || 0),
      newest: (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
    };
    return sorters[sort] ? [...list].sort(sorters[sort]) : list;
  }, [tours, search, city, language, maxPrice, sort]);
  const activeFilters = [city, language, maxPrice].filter(Boolean).length + (search ? 1 : 0);
  const clearFilters = () => {
    setSearch('');
    setCity('');
    setLanguage('');
    setMaxPrice('');
    setSort('recommended');
  };
  const getImage = (x) => (x ? assetUrl(x) : fallback);
  const meetingPoints = availability?.meetingPoints?.length
    ? availability.meetingPoints
    : selected?.meetingPoints || [];
  const selectedPoint = meetingPoints.find((point) => String(point._id) === String(meetingPointId)) || meetingPoints[0];
  const from = availability?.availableFrom || selected?.availableFrom || selected?.startTime || '09:00';
  const until = availability?.availableUntil || selected?.availableUntil || '18:00';
  const slotMinutes = Number(availability?.slotMinutes || selected?.slotMinutes || 30);
  const airportBuffer = Number(availability?.airportBufferMinutes || selected?.airportBufferMinutes || 90);

  const flightConstraint = useMemo(() => {
    if (arrivalMode !== 'flight' || !date || !landingDate || !validTime(landingTime))
      return { minimum: null, impossible: false, label: '' };
    if (landingDate > date)
      return { minimum: null, impossible: true, label: 'Your flight lands after the selected departure date.' };
    if (landingDate < date)
      return {
        minimum: null,
        impossible: false,
        label: 'Your flight arrives before the tour day, so the normal meeting start window applies.'
      };
    const landing = timeMinutes(landingTime);
    const travel = Number(selectedPoint?.travelFromAirportMinutes || 0);
    const minimum = landing + airportBuffer + travel;
    if (minimum >= 1440)
      return {
        minimum,
        impossible: true,
        label: 'The flight lands too late for a safe same-day meeting. Choose a later departure date.'
      };
    return {
      minimum,
      impossible: false,
      label: `Earliest safe meeting: ${minutesToTime(minimum)} (${airportBuffer} min airport buffer + ${travel} min travel).`
    };
  }, [arrivalMode, date, landingDate, landingTime, airportBuffer, selectedPoint?.travelFromAirportMinutes]);

  const timeSlots = useMemo(() => {
    const start = timeMinutes(from),
      end = timeMinutes(until);
    if (start === null || end === null || start >= end) return [];
    const minimum = flightConstraint.minimum !== null ? Math.max(start, flightConstraint.minimum) : start;
    const slots = [];
    for (let value = start; value <= end; value += slotMinutes) {
      if (value >= minimum) slots.push(minutesToTime(value));
    }
    return flightConstraint.impossible ? [] : slots;
  }, [from, until, slotMinutes, flightConstraint.minimum, flightConstraint.impossible]);

  useEffect(() => {
    if (requestedMeetingTime && !timeSlots.includes(requestedMeetingTime)) setRequestedMeetingTime('');
  }, [timeSlots, requestedMeetingTime]);

  const resetBookingForm = () => {
    setDate('');
    setTravelers(1);
    setArrivalMode('city');
    setFlightNumber('');
    setArrivalAirport('');
    setLandingDate('');
    setLandingTime('');
    setMeetingPointId('');
    setRequestedMeetingTime('');
    setMeetingNotes('');
    setMessage('');
    setError('');
  };
  const open = async (t) => {
    if (!user) {
      navigate(`/login?next=${encodeURIComponent(`/tours?book=${t._id}`)}`);
      return;
    }
    if (user.role !== 'tourist') {
      setError('Only tourist accounts can request a tour.');
      return;
    }
    setSelected(t);
    resetBookingForm();
    setReviews([]);
    try {
      const [r, rv] = await Promise.all([
        axios.get(`${API}/bookings/availability/${t._id}`, authHeader()),
        axios.get(`${API}/reviews/tour/${t._id}`)
      ]);
      setAvailability(r.data);
      setReviews(rv.data || []);
      const first = r.data?.meetingPoints?.[0];
      if (first) setMeetingPointId(String(first._id));
    } catch (e) {
      setError(e.response?.data?.message || 'Could not load availability');
    }
  };

  const request = async () => {
    if (!date) return setError('Choose one of the available guide dates.');
    if (!selectedPoint) return setError('Choose a meeting point.');
    if (arrivalMode === 'flight' && (!arrivalAirport.trim() || !landingDate || !validTime(landingTime)))
      return setError('Enter your arrival airport, landing date and landing time.');
    if (flightConstraint.impossible) return setError(flightConstraint.label);
    if (!requestedMeetingTime) return setError('Choose a meeting time from the guide’s meeting start window.');
    setBusy(true);
    setError('');
    try {
      const r = await axios.post(
        `${API}/bookings`,
        {
          tourId: selected._id,
          startDate: date,
          travelers: Number(travelers),
          requestedMeetingTime,
          meetingPointId: String(selectedPoint._id),
          arrivalMode,
          flightNumber,
          arrivalAirport,
          landingDate: arrivalMode === 'flight' ? landingDate : undefined,
          landingTime: arrivalMode === 'flight' ? landingTime : undefined,
          meetingNotes
        },
        authHeader()
      );
      setMessage(r.data.message || 'Request sent.');
      setAvailability((v) => ({
        ...v,
        dates: (v?.dates || []).map((x) => (x.date === date ? { ...x, status: 'requested' } : x))
      }));
      setDate('');
    } catch (e) {
      const serverMessage = e.response?.data?.message || 'Could not send request';
      setError(serverMessage);
      if (/already have an active request/i.test(serverMessage)) {
        const requestedDate = date;
        setAvailability((v) => ({
          ...v,
          dates: (v?.dates || []).map((x) => (x.date === requestedDate ? { ...x, status: 'requested' } : x))
        }));
        setDate('');
      } else if (/already booked/i.test(serverMessage)) {
        const bookedDate = date;
        setAvailability((v) => ({
          ...v,
          dates: (v?.dates || []).map((x) => (x.date === bookedDate ? { ...x, status: 'booked' } : x))
        }));
        setDate('');
      }
    } finally {
      setBusy(false);
    }
  };

  // Live price from the server: group discount + campaign, exactly as it will be saved.
  const { group: groupDiscounts, campaignFor } = usePricing();
  const [quote, setQuote] = useState(null);
  useEffect(() => {
    if (!selected?._id) {
      setQuote(null);
      return undefined;
    }
    let alive = true;
    const timer = window.setTimeout(() => {
      axios
        .get(`${API}/pricing/quote`, { params: { tourId: selected._id, travelers } })
        .then(({ data }) => alive && setQuote(data))
        .catch(() => alive && setQuote(null));
    }, 150);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [API, selected?._id, travelers]);

  const ready =
    date &&
    selectedPoint &&
    requestedMeetingTime &&
    !flightConstraint.impossible &&
    (arrivalMode === 'city' || (arrivalAirport.trim() && landingDate && landingTime));

  return (
    <main className="page">
      <SaleHero />
      <div className="pageTitle">
        <span className="eyebrow dark">Live guide availability</span>
        <h2>Available Tours</h2>
        <p>
          The guide defines real dates, working hours and safe meeting points. If you arrive by flight, TripStep
          calculates the earliest realistic meeting time.
        </p>
        <div className="tourSearch">
          <Search />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tours, cities, guides or languages..."
          />
          {search && (
            <button onClick={() => setSearch('')} aria-label="Clear search">
              <X />
            </button>
          )}
        </div>
        <div className="tourFilters">
          <SlidersHorizontal size={18} />
          <select aria-label="City" value={city} onChange={(e) => setCity(e.target.value)}>
            <option value="">All destinations</option>
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select aria-label="Language" value={language} onChange={(e) => setLanguage(e.target.value)}>
            <option value="">Any language</option>
            {languages.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
          <select aria-label="Maximum price" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)}>
            <option value="">Any price</option>
            {[100, 150, 200, 300, 500].map((v) => (
              <option key={v} value={v}>
                Up to ${v}
              </option>
            ))}
          </select>
          <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}>
            {Object.entries(SORTS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          {activeFilters > 0 && (
            <button type="button" className="textLink" onClick={clearFilters}>
              Clear filters
            </button>
          )}
        </div>
        {!loading && (
          <p className="resultCount">
            {filtered.length} tour{filtered.length === 1 ? '' : 's'} found
          </p>
        )}
        {error && !selected && <p className="error">{error}</p>}
      </div>
      {loading && (
        <div className="tourGrid">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeletonCard">
              <div className="skeleton img" />
              <div className="skeleton line" />
              <div className="skeleton line short" />
            </div>
          ))}
        </div>
      )}
      {!loading && !filtered.length && (
        <div className="emptyState">
          <Search size={42} />
          <h3>No tours match your search</h3>
          <p>Try another destination, language or price.</p>
          {activeFilters > 0 && (
            <button className="goldBtn" onClick={clearFilters}>
              Clear filters
            </button>
          )}
        </div>
      )}
      <div className="tourGrid">
        {filtered.map((t, i) => (
          <motion.article
            className="tourCard"
            key={t._id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: Math.min(i, 8) * 0.04 }}
          >
            <div className="tourMedia">
              <img src={getImage(t.image)} alt={t.title} loading="lazy" />
              <FavoriteButton tour={t} />
              {campaignFor(t._id) && <span className="saleRibbon">-{campaignFor(t._id).percent}%</span>}
              {(t.video || t.videoUrl) && (
                <Link to={`/tours/${t._id}`} className="videoBadge">
                  <PlayCircle size={15} /> Video
                </Link>
              )}
            </div>
            <div className="tourBody">
              <span className="pill">
                <MapPin size={14} />
                {t.city}
              </span>
              <h3>{t.title}</h3>
              <p>{t.description}</p>
              <div className="guideLine">
                <img src={getImage(t.guide?.image)} alt={t.guide?.name} />
                <div>
                  <b>
                    {t.guide?.name}
                    {isVerifiedGuide(t.guide) && (
                      <BadgeCheck size={15} className="verifiedTick" aria-label="Verified guide" />
                    )}
                  </b>
                  <span>
                    <Star size={14} /> {Number(t.guide?.rating || 0).toFixed(1)}
                  </span>
                </div>
              </div>
              <p className="meta">
                <Languages size={16} />
                {t.guide?.languages?.join(', ') || 'Languages not set'}
              </p>
              <p className="meta">
                <Clock3 size={16} />
                {t.durationDays || 1} day(s) · meeting start window {t.availableFrom || t.startTime || '09:00'}–
                {t.availableUntil || '18:00'}
              </p>
              <p className="meta">
                <Users size={16} />
                Up to {t.capacity || 20} travelers
              </p>
              <PopularityBadge tourId={t._id} />
              <PriceTag tour={t} />
              <div className="tourCardActions">
                <Link className="outlineBtn full" to={`/tours/${t._id}`}>
                  View experience
                </Link>
                <button className="goldBtn full" onClick={() => open(t)}>
                  <CalendarDays /> Check dates
                </button>
              </div>
            </div>
          </motion.article>
        ))}
      </div>
      {selected && (
        <div className="modal">
          <div className="modalCard wideBooking smartMeetingModal">
            <button className="modalClose" onClick={() => setSelected(null)}>
              <X />
            </button>
            <span className="eyebrow dark">Request first · agree on meeting · pay after acceptance</span>
            <h2>{selected.title}</h2>
            <div className="guidePlanSummary">
              <p>
                <b>Meeting start window:</b> {from} – {until}
              </p>
              <p>
                <b>Airport safety buffer:</b> {airportBuffer} minutes
              </p>
              <p>
                <b>Duration:</b> {availability?.durationDays || selected.durationDays || 1} day(s)
              </p>
              {(availability?.itinerary || selected.itinerary || []).length > 0 && (
                <div>
                  <b>Guide itinerary</b>
                  <ol>
                    {(availability?.itinerary || selected.itinerary).map((x, i) => (
                      <li key={i}>{x}</li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
            {reviews.length > 0 && (
              <section className="publicReviews">
                <div className="reviewsTitle">
                  <div>
                    <span className="eyebrow dark">Traveler stories</span>
                    <h3>Verified trip reviews</h3>
                  </div>
                  <b>
                    <Star /> {(reviews.reduce((a, r) => a + Number(r.rating || 0), 0) / reviews.length).toFixed(1)} ·{' '}
                    {reviews.length} reviews
                  </b>
                </div>
              </section>
            )}
            {availability && (
              <BookingCalendar
                dates={availability.dates || []}
                windowStart={availability.windowStart}
                windowEnd={availability.windowEnd}
                value={date}
                onChange={(value) => {
                  setDate(value);
                  setRequestedMeetingTime('');
                  if (arrivalMode === 'flight' && !landingDate) setLandingDate(value);
                }}
              />
            )}

            {date && (
              <section className="meetingPlanner">
                <div className="meetingPlannerHead">
                  <ShieldCheck />
                  <div>
                    <span className="eyebrow dark">SMART MEETING PLAN</span>
                    <h3>How will you arrive?</h3>
                    <p>The final time must fit both your arrival and the guide’s working hours.</p>
                  </div>
                </div>
                <div className="arrivalChoice">
                  <button
                    type="button"
                    className={arrivalMode === 'city' ? 'active' : ''}
                    onClick={() => {
                      setArrivalMode('city');
                      setRequestedMeetingTime('');
                    }}
                  >
                    <MapPin />
                    <b>I am already in the city</b>
                    <span>Choose directly from the guide’s available times.</span>
                  </button>
                  <button
                    type="button"
                    className={arrivalMode === 'flight' ? 'active' : ''}
                    onClick={() => {
                      setArrivalMode('flight');
                      setLandingDate(date);
                      setRequestedMeetingTime('');
                    }}
                  >
                    <Plane />
                    <b>I am arriving by flight</b>
                    <span>TripStep will add airport and transfer time automatically.</span>
                  </button>
                </div>

                {arrivalMode === 'flight' && (
                  <div className="flightArrivalForm">
                    <label>
                      Flight number <small>(optional)</small>
                      <input
                        value={flightNumber}
                        onChange={(e) => setFlightNumber(e.target.value)}
                        placeholder="e.g. LY123"
                      />
                    </label>
                    <label>
                      Arrival airport
                      <input
                        value={arrivalAirport}
                        onChange={(e) => setArrivalAirport(e.target.value)}
                        placeholder="e.g. Ben Gurion Airport"
                      />
                    </label>
                    <label>
                      Landing date
                      <input
                        type="date"
                        max={date}
                        value={landingDate}
                        onChange={(e) => {
                          setLandingDate(e.target.value);
                          setRequestedMeetingTime('');
                        }}
                      />
                    </label>
                    <label>
                      Expected landing time
                      <input
                        type="time"
                        value={landingTime}
                        onChange={(e) => {
                          setLandingTime(e.target.value);
                          setRequestedMeetingTime('');
                        }}
                      />
                    </label>
                  </div>
                )}
                {arrivalMode === 'flight' && flightConstraint.label && (
                  <div className={`flightTimeAdvice ${flightConstraint.impossible ? 'danger' : ''}`}>
                    <Plane />
                    <div>
                      <b>
                        {flightConstraint.impossible
                          ? 'This departure does not fit your flight'
                          : 'Arrival time protected'}
                      </b>
                      <p>{flightConstraint.label}</p>
                    </div>
                  </div>
                )}

                <div className="meetingPointChooser">
                  <h4>
                    <MapPin /> Choose a guide-approved meeting point
                  </h4>
                  <div>
                    {meetingPoints.map((point) => (
                      <button
                        type="button"
                        key={String(point._id)}
                        className={String(selectedPoint?._id) === String(point._id) ? 'active' : ''}
                        onClick={() => {
                          setMeetingPointId(String(point._id));
                          setRequestedMeetingTime('');
                        }}
                      >
                        <b>{point.label}</b>
                        <span>{point.address}</span>
                        {arrivalMode === 'flight' && (
                          <small>~{Number(point.travelFromAirportMinutes || 0)} min from airport</small>
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="meetingTimeChooser">
                  <h4>
                    <Clock3 /> Choose your preferred meeting time
                  </h4>
                  <p>
                    The guide accepts first-meeting starts between {from}–{until}. The guide can accept this time or
                    suggest another valid time.
                  </p>
                  <div className="meetingTimeGrid">
                    {timeSlots.map((slot) => (
                      <button
                        type="button"
                        key={slot}
                        className={requestedMeetingTime === slot ? 'active' : ''}
                        onClick={() => setRequestedMeetingTime(slot)}
                      >
                        {slot}
                      </button>
                    ))}
                  </div>
                  {!timeSlots.length && !flightConstraint.impossible && (
                    <p className="error">No valid meeting times are available for this date.</p>
                  )}
                </div>

                <label className="meetingNotes">
                  Notes for the guide <small>(optional)</small>
                  <textarea
                    value={meetingNotes}
                    onChange={(e) => setMeetingNotes(e.target.value)}
                    placeholder="Hotel name, luggage note, mobility need, or anything useful for the first meeting..."
                  />
                </label>
              </section>
            )}

            {campaignFor(selected._id) && (
              <div className="modalPromo">
                <b>
                  🎉 {campaignFor(selected._id).title}: {campaignFor(selected._id).percent}% off
                </b>
                {campaignFor(selected._id).note && <span>{campaignFor(selected._id).note}</span>}
              </div>
            )}
            <div className="travelerSelector">
              <div>
                <b>Travelers</b>
                <span>Choose your group size</span>
                {groupDiscounts?.enabled && groupDiscounts.tiers?.length > 0 && (
                  <div className="tierChips">
                    {groupDiscounts.tiers.map((tier) => (
                      <em key={tier.minTravelers} className={travelers >= tier.minTravelers ? 'reached' : ''}>
                        {tier.minTravelers}+ → {tier.percent}% off
                      </em>
                    ))}
                  </div>
                )}
              </div>
              <div className="travelerStepper">
                <button type="button" onClick={() => setTravelers((v) => Math.max(1, Number(v) - 1))}>
                  −
                </button>
                <strong>{travelers}</strong>
                <button
                  type="button"
                  onClick={() => setTravelers((v) => Math.min(selected.capacity || 20, Number(v) + 1))}
                >
                  +
                </button>
              </div>
            </div>
            {quote?.nextTier &&
              quote.nextTier.travelersToAdd <= 3 &&
              Number(travelers) + quote.nextTier.travelersToAdd <= Number(selected.capacity || 20) && (
                <p className="tierHint">
                  Add {quote.nextTier.travelersToAdd} more traveler{quote.nextTier.travelersToAdd === 1 ? '' : 's'} to
                  get <b>{quote.nextTier.percent}% group discount</b>.
                </p>
              )}
            {ready && (
              <div className="bookingPriceSummary">
                <div>
                  <span>
                    {date} · {requestedMeetingTime} · {selectedPoint?.label}
                  </span>
                </div>
                <PriceBreakdown
                  quote={
                    quote || {
                      subtotal: Number(selected.price || 0) * Number(travelers),
                      total: Number(selected.price || 0) * Number(travelers),
                      discountTotal: 0
                    }
                  }
                />
                <small>
                  You are sending a request only. The guide can accept your time or suggest another one. Payment opens
                  only after the meeting time is agreed.
                </small>
              </div>
            )}
            {error && <p className="error">{error}</p>}
            {message ? (
              <div className="successBox">
                <b>{message}</b>
                <p>Open “My Bookings” to see whether the guide accepted your time or suggested another one.</p>
              </div>
            ) : (
              <button className="goldBtn full finalRequestBtn" disabled={busy || !ready} onClick={request}>
                {busy ? 'Sending request...' : ready ? 'Send meeting request' : 'Complete the meeting plan first'}
              </button>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
