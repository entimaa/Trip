import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { Link, useLocation } from 'react-router-dom';
import {
  ChevronDown,
  CreditCard,
  HelpCircle,
  Percent,
  Search,
  ShieldCheck,
  UserRound,
  CalendarDays,
  Compass,
  X
} from 'lucide-react';
import { API } from '../utils/assets';
import { usePricing } from '../context/PricingContext';

const CATEGORIES = [
  ['all', 'All questions', HelpCircle],
  ['booking', 'Booking', CalendarDays],
  ['discounts', 'Discounts', Percent],
  ['payment', 'Payment', CreditCard],
  ['cancellation', 'Cancellation', ShieldCheck],
  ['guides', 'Guides', Compass],
  ['account', 'Account', UserRound]
];

export default function Faq() {
  const { hash } = useLocation();
  const { group, campaigns } = usePricing();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState(hash === '#discounts' ? 'discounts' : 'all');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(null);

  useEffect(() => {
    axios
      .get(`${API}/faq`)
      .then(({ data }) => setItems(Array.isArray(data) ? data : []))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter(
      (item) =>
        (category === 'all' || item.category === category) &&
        (!q || `${item.question} ${item.answer}`.toLowerCase().includes(q))
    );
  }, [items, category, query]);

  const showDiscountBox = category === 'all' || category === 'discounts';

  return (
    <main className="page faqPage">
      <div className="pageTitle faqHero">
        <span className="eyebrow dark">Help center</span>
        <h2>Frequently asked questions</h2>
        <p>Everything about booking, smart meeting times, group discounts, payment and cancellation.</p>
        <div className="tourSearch">
          <Search />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search a question, e.g. “discount” or “refund”…"
          />
          {query && (
            <button onClick={() => setQuery('')} aria-label="Clear search">
              <X />
            </button>
          )}
        </div>
      </div>

      <div className="faqTabs" role="tablist">
        {CATEGORIES.map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={category === key}
            className={category === key ? 'active' : ''}
            onClick={() => {
              setCategory(key);
              setOpen(null);
            }}
          >
            <Icon size={16} /> {label}
          </button>
        ))}
      </div>

      {showDiscountBox && (group?.tiers?.length > 0 || campaigns.length > 0) && (
        <section className="faqDiscounts" id="discounts">
          <div>
            <h3>
              <Percent size={18} /> Group discounts right now
            </h3>
            {group?.enabled && group.tiers.length ? (
              <table>
                <thead>
                  <tr>
                    <th>Travelers in one booking</th>
                    <th>Discount</th>
                  </tr>
                </thead>
                <tbody>
                  {group.tiers.map((t) => (
                    <tr key={t.minTravelers}>
                      <td>{t.minTravelers} or more</td>
                      <td>
                        <b>{t.percent}%</b>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="mutedText">No group discounts at the moment.</p>
            )}
          </div>
          <div>
            <h3>🎉 Running campaigns</h3>
            {campaigns.length ? (
              <ul>
                {campaigns.map((c) => (
                  <li key={c.id}>
                    <b>
                      {c.title} — {c.percent}% off
                    </b>{' '}
                    {c.scope === 'all' ? 'on all tours' : 'on selected tours'}
                    <br />
                    <small>
                      {c.note ? `${c.note} · ` : ''}until{' '}
                      {new Date(c.endsAt).toLocaleDateString('en-GB', {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric'
                      })}
                    </small>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mutedText">No campaign is running now. Check back soon!</p>
            )}
          </div>
        </section>
      )}

      {loading ? (
        <div className="faqList">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton line" style={{ height: 54 }} />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="emptyState">
          <HelpCircle size={42} />
          <h3>No question matches your search</h3>
          <p>Try other words, or ask us directly.</p>
        </div>
      ) : (
        <div className="faqList">
          {filtered.map((item) => {
            const id = String(item._id);
            const isOpen = open === id;
            return (
              <article key={id} className={`faqItem ${isOpen ? 'open' : ''}`}>
                <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : id)}>
                  <span>{item.question}</span>
                  <ChevronDown size={20} />
                </button>
                {isOpen && <p>{item.answer}</p>}
              </article>
            );
          })}
        </div>
      )}

      <div className="faqContact">
        <div>
          <h3>Still have a question?</h3>
          <p>Ask on any tour page, or send us a message.</p>
        </div>
        <Link className="goldBtn" to="/contact">
          Contact us
        </Link>
      </div>
    </main>
  );
}
