import { useEffect, useState } from 'react';
import axios from 'axios';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  CalendarCheck2,
  Clock3,
  Compass,
  CreditCard,
  MapPin,
  Plane,
  Search,
  ShieldCheck,
  Star,
  Users
} from 'lucide-react';
import { API, imageOrFallback, money } from '../utils/assets';
import { useAuth } from '../context/AuthContext';
import FavoriteButton from '../components/FavoriteButton';
import SaleHero from '../components/SaleHero';

const steps = [
  {
    icon: Search,
    title: 'Choose a tour',
    text: 'Browse experiences from verified local guides and open the live 60-day calendar.'
  },
  {
    icon: Plane,
    title: 'Plan the meeting',
    text: 'Arriving by flight? TripStep adds the airport buffer and transfer time automatically.'
  },
  {
    icon: CalendarCheck2,
    title: 'Guide accepts',
    text: 'The guide accepts your time or suggests another. Nothing is charged before you agree.'
  },
  {
    icon: CreditCard,
    title: 'Pay & travel',
    text: 'Pay within 24 hours to lock the date, unlock your guide’s contact and enjoy the trip.'
  }
];

const roles = [
  {
    icon: Users,
    title: 'For travelers',
    points: [
      'Real availability, no double bookings',
      'Safe meeting time after landing',
      'Verified reviews after each trip'
    ],
    cta: 'Explore tours',
    to: '/tours'
  },
  {
    icon: Compass,
    title: 'For guides',
    points: [
      'Open your own dates and meeting hours',
      'Accept, reschedule or decline requests',
      'Monthly reports and traveler ratings'
    ],
    cta: 'Become a guide',
    to: '/register?role=guide'
  },
  {
    icon: ShieldCheck,
    title: 'For administrators',
    points: ['Approve guides and moderate tours', 'Live analytics and audit log', 'Monthly CSV reports'],
    cta: 'Learn more',
    to: '/#how-it-works'
  }
];

function StatCounter({ value, label }) {
  return (
    <div className="homeStat">
      <b>{value === null ? '—' : Number(value).toLocaleString('en')}</b>
      <span>{label}</span>
    </div>
  );
}

export default function Home() {
  const { user } = useAuth();
  const [tours, setTours] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    Promise.allSettled([axios.get(`${API}/tours`), axios.get(`${API}/stats/public`)]).then(([t, s]) => {
      if (!alive) return;
      if (t.status === 'fulfilled' && Array.isArray(t.value.data)) {
        const ranked = [...t.value.data].sort((a, b) => Number(b.guide?.rating || 0) - Number(a.guide?.rating || 0));
        setTours(ranked.slice(0, 3));
      }
      if (s.status === 'fulfilled') setStats(s.value.data);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  return (
    <main className="tripstepHome">
      <section className="tripstepHero homeHero">
        <div className="tripstepHeroShade" />
        <motion.div
          className="tripstepHeroCopy tripstepHeroCopySimple"
          initial={{ opacity: 0, y: 26 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.75 }}
        >
          <span className="tripstepKicker">
            <Compass size={15} /> TRIPSTEP · LOCAL TRAVEL, MADE PERSONAL
          </span>
          <h1>
            Travel deeper.
            <br />
            <em>Step by step.</em>
          </h1>
          <p>
            Find a trusted local guide, choose a real available date, and meet at a time that fits your flight — before
            you pay anything.
          </p>
          <div className="heroActions">
            <Link className="goldBtn premiumCta" to="/tours">
              Explore tours <ArrowRight size={18} />
            </Link>
            {!user && (
              <Link className="heroOutlineCta" to="/register?role=guide">
                Become a guide
              </Link>
            )}
          </div>
        </motion.div>
      </section>

      <section className="homeStats" aria-label="Platform numbers">
        <StatCounter value={stats?.tours ?? null} label="Live tours" />
        <StatCounter value={stats?.guides ?? null} label="Approved guides" />
        <StatCounter value={stats?.cities ?? null} label="Destinations" />
        <StatCounter value={stats?.trips ?? null} label="Confirmed trips" />
      </section>

      <div className="homeSale">
        <SaleHero />
      </div>

      <section className="homeSection" id="how-it-works">
        <div className="homeSectionHead">
          <span className="eyebrow dark">How it works</span>
          <h2>From request to meeting point in four steps</h2>
          <p>
            TripStep solves the hardest part of booking a local guide abroad: agreeing on a realistic first meeting.
          </p>
        </div>
        <div className="stepsGrid">
          {steps.map(({ icon: Icon, title, text }, index) => (
            <motion.article
              key={title}
              className="stepCard"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: index * 0.08 }}
            >
              <span className="stepNumber">{String(index + 1).padStart(2, '0')}</span>
              <Icon />
              <h3>{title}</h3>
              <p>{text}</p>
            </motion.article>
          ))}
        </div>
      </section>

      <section className="homeSection featuredSection">
        <div className="homeSectionHead row">
          <div>
            <span className="eyebrow dark">Featured experiences</span>
            <h2>Top-rated tours right now</h2>
          </div>
          <Link to="/tours" className="textLink">
            View all tours →
          </Link>
        </div>
        {loading ? (
          <div className="featuredGrid">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeletonCard">
                <div className="skeleton img" />
                <div className="skeleton line" />
                <div className="skeleton line short" />
              </div>
            ))}
          </div>
        ) : tours.length ? (
          <div className="featuredGrid">
            {tours.map((tour) => (
              <article key={tour._id} className="featuredCard">
                <FavoriteButton tour={tour} />
                <Link to={`/tours/${tour._id}`} className="featuredLink">
                  <div className="featuredImage">
                    <img src={imageOrFallback(tour.image)} alt={tour.title} loading="lazy" />
                  </div>
                  <div className="featuredBody">
                    <span className="pill">
                      <MapPin size={14} />
                      {tour.city}
                    </span>
                    <h3>{tour.title}</h3>
                    <div className="featuredMeta">
                      <span>
                        <Star size={15} /> {Number(tour.guide?.rating || 0).toFixed(1)}
                      </span>
                      <span>
                        <Clock3 size={15} /> {tour.durationDays || 1} day(s)
                      </span>
                      <b>
                        {money(tour.price)} <small>/ traveler</small>
                      </b>
                    </div>
                  </div>
                </Link>
              </article>
            ))}
          </div>
        ) : (
          <p className="mutedText">New tours are being prepared by our guides. Check back soon.</p>
        )}
      </section>

      <section className="homeSection">
        <div className="homeSectionHead">
          <span className="eyebrow dark">One platform, three roles</span>
          <h2>Built for everyone in the trip</h2>
        </div>
        <div className="rolesGrid">
          {roles.map(({ icon: Icon, title, points, cta, to }) => (
            <article key={title} className="roleCard">
              <Icon />
              <h3>{title}</h3>
              <ul>
                {points.map((point) => (
                  <li key={point}>
                    <BadgeCheck size={16} /> {point}
                  </li>
                ))}
              </ul>
              <Link to={to} className="textLink">
                {cta} →
              </Link>
            </article>
          ))}
        </div>
      </section>

      <section className="homeCta">
        <div>
          <h2>Ready for your next trip?</h2>
          <p>Sending a request is free. You pay only after your guide accepts the meeting time.</p>
        </div>
        <Link className="goldBtn premiumCta" to="/tours">
          Find a tour <ArrowRight size={18} />
        </Link>
      </section>
    </main>
  );
}
