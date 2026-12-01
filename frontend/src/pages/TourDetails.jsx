import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, BadgeCheck, CalendarDays, Clock3, Languages, MapPin, ShieldCheck, Star, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import FavoriteButton from '../components/FavoriteButton';
import LocationMap from '../components/LocationMap';
import TourComments from '../components/TourComments';
import PriceTag from '../components/PriceTag';
import PopularityBadge from '../components/PopularityBadge';
import { usePricing } from '../context/PricingContext';
import { assetUrl, imageOrFallback, isVerifiedGuide } from '../utils/assets';

export default function TourDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { campaignFor, group } = usePricing();
  const { API } = useAuth();
  const [tour, setTour] = useState(null),
    [reviews, setReviews] = useState([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState('');

  const image = (x) => imageOrFallback(x);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    Promise.all([axios.get(`${API}/tours/${id}`), axios.get(`${API}/reviews/tour/${id}`)])
      .then(([t, r]) => {
        if (!alive) return;
        setTour(t.data);
        setReviews(Array.isArray(r.data) ? r.data : []);
      })
      .catch((e) => alive && setError(e.response?.data?.message || 'Could not load this tour.'))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [API, id]);

  const rating = useMemo(() => {
    if (reviews.length) return reviews.reduce((s, r) => s + Number(r.rating || 0), 0) / reviews.length;
    return Number(tour?.guide?.rating || 0);
  }, [reviews, tour]);

  if (loading)
    return (
      <main className="page">
        <div className="detailLoading">Preparing your experience…</div>
      </main>
    );
  if (error || !tour)
    return (
      <main className="page">
        <div className="detailError">
          <h2>Tour unavailable</h2>
          <p>{error}</p>
          <Link className="goldBtn" to="/tours">
            Explore tours
          </Link>
        </div>
      </main>
    );

  const guide = tour.guide || {};
  const verified = isVerifiedGuide(guide);
  const campaign = campaignFor(tour._id);
  const video = tour.video || tour.videoUrl;
  return (
    <main className="tourDetailPage">
      <section className="tourDetailHero">
        <img src={image(tour.image)} alt={tour.title} />
        <div className="tourDetailShade" />
        <div className="tourDetailHeroContent">
          <div className="detailTopActions">
            <button className="detailBack" onClick={() => navigate(-1)}>
              <ArrowLeft /> Back
            </button>
            <FavoriteButton tour={tour} className="onDark" />
          </div>
          <span className="detailLocation">
            <MapPin />
            {tour.city}
          </span>
          <h1>{tour.title}</h1>
          <div className="detailHeroMeta">
            <span>
              <Star /> {rating.toFixed(1)} {reviews.length ? `(${reviews.length} verified reviews)` : ''}
            </span>
            <span>
              <Clock3 /> {tour.durationDays || 1} day(s)
            </span>
            <span>
              <Users /> Up to {tour.capacity || 20}
            </span>
          </div>
        </div>
      </section>

      <div className="tourDetailLayout">
        <div className="tourDetailMain">
          <section className="detailSection">
            <span className="eyebrow dark">Curated local experience</span>
            <h2>About this tour</h2>
            <p className="detailLead">{tour.description}</p>
            <PopularityBadge tourId={tour._id} detailed />
            <div className="detailFacts">
              <article>
                <Clock3 />
                <div>
                  <small>Meeting start window</small>
                  <b>
                    {tour.availableFrom || tour.startTime || '09:00'} – {tour.availableUntil || '18:00'}
                  </b>
                </div>
              </article>
              <article>
                <MapPin />
                <div>
                  <small>Meeting points</small>
                  <b>
                    {tour.meetingPoints?.length
                      ? `${tour.meetingPoints.length} guide-approved options`
                      : tour.meetingPoint || tour.city}
                  </b>
                </div>
              </article>
              <article>
                <Languages />
                <div>
                  <small>Languages</small>
                  <b>{guide.languages?.join(' · ') || 'Ask your guide'}</b>
                </div>
              </article>
              <article>
                <Users />
                <div>
                  <small>Group size</small>
                  <b>Up to {tour.capacity || 20} travelers</b>
                </div>
              </article>
            </div>
          </section>

          {video && (
            <section className="detailSection">
              <span className="eyebrow dark">Watch the experience</span>
              <h2>Tour video</h2>
              <video
                className="detailVideo"
                src={assetUrl(video)}
                poster={image(tour.image)}
                controls
                preload="metadata"
              />
            </section>
          )}

          {(tour.itinerary || []).length > 0 && (
            <section className="detailSection">
              <span className="eyebrow dark">Your day, thoughtfully planned</span>
              <h2>Itinerary</h2>
              <div className="itineraryTimeline">
                {tour.itinerary.map((step, i) => (
                  <article key={i}>
                    <span>{String(i + 1).padStart(2, '0')}</span>
                    <div>
                      <b>{step}</b>
                      <p>Planned by your local guide and coordinated around the selected departure.</p>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          <section className="detailSection">
            <div className="sectionHeadingRow">
              <div>
                <span className="eyebrow dark">Your local expert</span>
                <h2>Meet your guide</h2>
              </div>
              <Link to={`/guides/${guide._id}`} className="textLink">
                View full profile →
              </Link>
            </div>
            <Link to={`/guides/${guide._id}`} className="guideFeatureCard">
              <img src={image(guide.image)} alt={guide.name} />
              <div>
                <div className="verifiedName">
                  <h3>{guide.name}</h3>
                  {verified && <BadgeCheck aria-label="Verified guide" />}
                </div>
                <p>{guide.bio || `A local guide creating memorable experiences in ${tour.city}.`}</p>
                <div className="guideFeatureMeta">
                  <span>
                    <Star /> {Number(guide.rating || rating).toFixed(1)}
                  </span>
                  <span>{guide.experienceYears || 0}+ years experience</span>
                  <span>{guide.specialties?.slice(0, 3).join(' · ') || 'Local experiences'}</span>
                </div>
              </div>
            </Link>
          </section>

          <TourComments tourId={tour._id} />

          <LocationMap
            location={tour.meetingPoints?.[0]?.address || tour.meetingPoint || tour.city}
            title="Main meeting area"
          />

          <section className="detailSection">
            <div className="sectionHeadingRow">
              <div>
                <span className="eyebrow dark">Traveler stories</span>
                <h2>Verified trip reviews</h2>
              </div>
              {reviews.length > 0 && (
                <b className="ratingSummary">
                  <Star /> {rating.toFixed(1)} · {reviews.length}
                </b>
              )}
            </div>
            {reviews.length ? (
              <div className="detailReviews">
                {reviews.slice(0, 6).map((r) => (
                  <article key={r._id}>
                    <div className="reviewStars">
                      {'★'.repeat(r.rating)}
                      {'☆'.repeat(5 - r.rating)}
                    </div>
                    <p>{r.comment || 'A memorable experience.'}</p>
                    <small>
                      <ShieldCheck /> Verified trip · {r.author?.name || 'Traveler'}
                    </small>
                  </article>
                ))}
              </div>
            ) : (
              <p className="mutedText">This experience is new. Be among the first travelers to review it.</p>
            )}
          </section>
        </div>

        <aside className="tourBookingCard">
          <span className="eyebrow dark">Private guided experience</span>
          <PriceTag tour={tour} className="bookingPrice" />
          {campaign && (
            <p className="asideCampaign">
              🎉 {campaign.title}
              {campaign.note ? ` — ${campaign.note}` : ''}
            </p>
          )}
          {group?.enabled && group.tiers?.length > 0 && (
            <div className="asideTiers">
              <small>Group discounts</small>
              {group.tiers.map((t) => (
                <span key={t.minTravelers}>
                  {t.minTravelers}+ travelers · <b>{t.percent}% off</b>
                </span>
              ))}
              <Link to="/faq#discounts" className="textLink">
                How discounts work →
              </Link>
            </div>
          )}
          <div className="bookingMiniFacts">
            <span>
              <CalendarDays /> Live guide dates
            </span>
            <span>
              <ShieldCheck /> Pay after guide acceptance
            </span>
            {verified && (
              <span>
                <BadgeCheck /> Verified guide
              </span>
            )}
          </div>
          <button className="goldBtn full" onClick={() => navigate(`/tours?book=${tour._id}`)}>
            Check dates & request
          </button>
          <p>No charge is made when you send a request.</p>
        </aside>
      </div>
    </main>
  );
}
