import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { Link, useParams } from 'react-router-dom';
import { BadgeCheck, BriefcaseBusiness, Languages, MapPin, Star } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { imageOrFallback, isVerifiedGuide } from '../utils/assets';

export default function GuideProfile() {
  const { id } = useParams(),
    { API } = useAuth();
  const [guide, setGuide] = useState(null),
    [tours, setTours] = useState([]),
    [reviews, setReviews] = useState([]),
    [error, setError] = useState('');
  const img = (x) => imageOrFallback(x);
  useEffect(() => {
    Promise.all([axios.get(`${API}/guides/${id}`), axios.get(`${API}/tours`), axios.get(`${API}/reviews/guide/${id}`)])
      .then(([g, t, r]) => {
        setGuide(g.data);
        setTours((t.data || []).filter((x) => x.guide?._id === id));
        setReviews(r.data || []);
      })
      .catch((e) => setError(e.response?.data?.message || 'Could not load guide profile.'));
  }, [API, id]);
  const rating = useMemo(
    () =>
      reviews.length
        ? reviews.reduce((s, r) => s + Number(r.rating || 0), 0) / reviews.length
        : Number(guide?.rating || 0),
    [reviews, guide]
  );
  if (error)
    return (
      <main className="page">
        <div className="detailError">
          <h2>Guide unavailable</h2>
          <p>{error}</p>
        </div>
      </main>
    );
  if (!guide)
    return (
      <main className="page">
        <div className="detailLoading">Loading guide profile…</div>
      </main>
    );
  return (
    <main className="guidePublicPage">
      <section className="guideCover">
        <img src={img(guide.coverImage)} alt="" />
        <div className="guideCoverShade" />
      </section>
      <section className="guideIdentity">
        <img className="guideAvatarLarge" src={img(guide.image)} alt={guide.name} />
        <div>
          <div className="verifiedName">
            <h1>{guide.name}</h1>
            {isVerifiedGuide(guide) && <BadgeCheck aria-label="Verified guide" />}
          </div>
          <p className="guideRating">
            <Star /> {rating.toFixed(1)} · {reviews.length || guide.reviewCount || 0} reviews
          </p>
        </div>
        {isVerifiedGuide(guide) && (
          <div className="guideTrustBadge">
            <BadgeCheck /> Verified guide
          </div>
        )}
      </section>
      <div className="guidePublicLayout">
        <div>
          <section className="detailSection">
            <span className="eyebrow dark">Local expertise</span>
            <h2>About {guide.name?.split(' ')[0]}</h2>
            <p className="detailLead">
              {guide.bio || 'This guide creates personal, locally informed travel experiences.'}
            </p>
            <div className="guideStats">
              <article>
                <BriefcaseBusiness />
                <b>{guide.experienceYears || 0}+ years</b>
                <small>Experience</small>
              </article>
              <article>
                <Languages />
                <b>{guide.languages?.length || 0}</b>
                <small>Languages</small>
              </article>
              <article>
                <MapPin />
                <b>{guide.cities?.length || 0}</b>
                <small>Destinations</small>
              </article>
              <article>
                <Star />
                <b>{rating.toFixed(1)}</b>
                <small>Traveler rating</small>
              </article>
            </div>
            <div className="profileTags">
              {guide.languages?.map((x) => (
                <span key={`l-${x}`}>{x}</span>
              ))}
              {guide.specialties?.map((x) => (
                <span key={`s-${x}`}>{x}</span>
              ))}
            </div>
          </section>
          {guide.gallery?.length > 0 && (
            <section className="detailSection">
              <span className="eyebrow dark">From the road</span>
              <h2>Gallery</h2>
              <div className="guideGallery">
                {guide.gallery.slice(0, 6).map((x, i) => (
                  <img key={i} src={img(x)} alt={`${guide.name} travel ${i + 1}`} />
                ))}
              </div>
            </section>
          )}
          <section className="detailSection">
            <span className="eyebrow dark">Explore together</span>
            <h2>Tours by {guide.name?.split(' ')[0]}</h2>
            {tours.length ? (
              <div className="profileTourGrid">
                {tours.slice(0, 4).map((t) => (
                  <Link to={`/tours/${t._id}`} key={t._id}>
                    <img src={img(t.image)} alt={t.title} />
                    <div>
                      <small>{t.city}</small>
                      <h3>{t.title}</h3>
                      <b>${Number(t.price || 0).toFixed(0)} / traveler</b>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="mutedText">No public tours are available right now.</p>
            )}
          </section>
          <section className="detailSection">
            <span className="eyebrow dark">Verified experiences</span>
            <h2>Traveler reviews</h2>
            {reviews.length ? (
              <div className="detailReviews">
                {reviews.slice(0, 8).map((r) => (
                  <article key={r._id}>
                    <div className="reviewStars">
                      {'★'.repeat(r.rating)}
                      {'☆'.repeat(5 - r.rating)}
                    </div>
                    <p>{r.comment || 'Wonderful guide.'}</p>
                    <small>
                      {r.author?.name || 'Verified traveler'}
                      {r.tour?.title ? ` · ${r.tour.title}` : ''}
                    </small>
                  </article>
                ))}
              </div>
            ) : (
              <p className="mutedText">No published reviews yet.</p>
            )}
          </section>
        </div>
        <aside className="guideProfileAside">
          <span className="eyebrow dark">Guide at a glance</span>
          <h3>{guide.name}</h3>
          <p>
            <Languages /> {guide.languages?.join(', ') || 'Languages not listed'}
          </p>
          <p>
            <MapPin /> {guide.cities?.join(', ') || 'Destinations not listed'}
          </p>
          <p>
            <BriefcaseBusiness /> {guide.experienceYears || 0}+ years experience
          </p>
          <Link className="goldBtn full" to="/tours">
            Browse experiences
          </Link>
        </aside>
      </div>
    </main>
  );
}
