import React, { Suspense, lazy, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import axios from 'axios';
import './style.css';
import './styles/additions.css';
import { AuthProvider, useAuth } from './context/AuthContext';
import { FavoritesProvider } from './context/FavoritesContext';
import { PricingProvider } from './context/PricingContext';
import PromoBanner from './components/PromoBanner';
import Faq from './pages/Faq';
import { UIProvider } from './components/UIProvider';
import ErrorBoundary from './components/ErrorBoundary';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import Tours from './pages/Tours';
import TourDetails from './pages/TourDetails';
import GuideProfile from './pages/GuideProfile';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import Contact from './pages/Contact';
import NotFound from './pages/NotFound';
import { API, FALLBACK_IMAGE } from './utils/assets';

// If an uploaded image file is missing, show a neutral travel photo instead of a broken icon.
if (typeof window !== 'undefined') {
  window.addEventListener(
    'error',
    (event) => {
      const el = event.target;
      if (el instanceof HTMLImageElement && !el.dataset.fallback && !el.src.startsWith('blob:')) {
        el.dataset.fallback = '1';
        el.src = FALLBACK_IMAGE;
      }
    },
    true
  );
}

// Signed-in areas are loaded on demand to keep the first page fast.
const GuideDashboard = lazy(() => import('./pages/GuideDashboard'));
const TouristBookings = lazy(() => import('./pages/TouristBookings'));
const Payment = lazy(() => import('./pages/Payment'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const Profile = lazy(() => import('./pages/Profile'));
const Favorites = lazy(() => import('./pages/Favorites'));
const Receipt = lazy(() => import('./pages/Receipt'));

function Protected({ roles, children }) {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

/** Scrolls to the top on navigation, or to #anchor when the URL has one. */
function ScrollManager() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }
    window.scrollTo({ top: 0 });
  }, [pathname, hash]);
  return null;
}

function createSessionId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `ts-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function PageLoader() {
  return (
    <main className="page">
      <div className="detailLoading">Loading…</div>
    </main>
  );
}

function Layout() {
  const { pathname } = useLocation();
  const hideFooter = pathname.startsWith('/admin');
  return (
    <>
      <ScrollManager />
      <Navbar />
      <PromoBanner />
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/tours" element={<Tours />} />
          <Route path="/tours/:id" element={<TourDetails />} />
          <Route path="/guides/:id" element={<GuideProfile />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/faq" element={<Faq />} />
          <Route
            path="/receipt/:id"
            element={
              <Protected roles={['tourist']}>
                <Receipt />
              </Protected>
            }
          />
          <Route
            path="/profile"
            element={
              <Protected>
                <Profile />
              </Protected>
            }
          />
          <Route
            path="/favorites"
            element={
              <Protected roles={['tourist']}>
                <Favorites />
              </Protected>
            }
          />
          <Route
            path="/bookings"
            element={
              <Protected roles={['tourist']}>
                <TouristBookings />
              </Protected>
            }
          />
          <Route
            path="/payment/:id"
            element={
              <Protected roles={['tourist']}>
                <Payment />
              </Protected>
            }
          />
          <Route
            path="/guide"
            element={
              <Protected roles={['guide']}>
                <GuideDashboard />
              </Protected>
            }
          />
          <Route
            path="/admin"
            element={
              <Protected roles={['admin']}>
                <AdminDashboard />
              </Protected>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      {!hideFooter && <Footer />}
    </>
  );
}

function App() {
  useEffect(() => {
    try {
      const sessionId = sessionStorage.getItem('tripstepVisitor') || createSessionId();
      sessionStorage.setItem('tripstepVisitor', sessionId);
      axios.post(`${API}/visitors/track`, { sessionId, path: window.location.pathname }).catch(() => {});
    } catch (error) {
      console.warn('Visitor tracking was skipped:', error);
    }
  }, []);

  return (
    <AuthProvider>
      <BrowserRouter>
        <UIProvider>
          <FavoritesProvider>
            <PricingProvider>
              <Layout />
            </PricingProvider>
          </FavoritesProvider>
        </UIProvider>
      </BrowserRouter>
    </AuthProvider>
  );
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('The root element is missing from index.html');

createRoot(rootElement).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
