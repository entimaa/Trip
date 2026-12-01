import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { HelpCircle, CalendarDays, Compass, Heart, LogOut, Map, Menu, ShieldCheck, UserRound, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { imageOrFallback } from '../utils/assets';
import NotificationBell from './NotificationBell';
import logo from '../assets/logo.svg';

export default function Navbar() {
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  const signOut = () => {
    logout();
    navigate('/');
  };
  const initials = (user?.name || '?')
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <nav className={`nav ${menuOpen ? 'menuOpen' : ''}`}>
      <Link to="/" className="brand">
        <img src={logo} alt="TripStep logo" />
      </Link>
      <div className="navRight">
        {user && <NotificationBell />}
        <button
          type="button"
          className="navToggle"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((v) => !v)}
        >
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>
      <div className="navLinks">
        <NavLink to="/tours">
          <Map size={17} /> Tours
        </NavLink>
        <NavLink to="/faq">
          <HelpCircle size={17} /> FAQ
        </NavLink>
        {user?.role === 'guide' && (
          <NavLink to="/guide">
            <Compass size={17} /> Guide Studio
          </NavLink>
        )}
        {user?.role === 'tourist' && (
          <NavLink to="/bookings">
            <CalendarDays size={17} /> My Bookings
          </NavLink>
        )}
        {user?.role === 'tourist' && (
          <NavLink to="/favorites">
            <Heart size={17} /> Favorites
          </NavLink>
        )}
        {user?.role === 'admin' && (
          <NavLink to="/admin">
            <ShieldCheck size={17} /> Admin
          </NavLink>
        )}
        {!user ? (
          <>
            <NavLink to="/login">Login</NavLink>
            <NavLink className="goldBtn small" to="/register">
              Join Now
            </NavLink>
          </>
        ) : (
          <>
            <NavLink to="/profile" className="navProfile" title="My profile">
              {user.image ? (
                <img src={imageOrFallback(user.image)} alt="" />
              ) : (
                <span className="navAvatar">{initials}</span>
              )}
              <span className="navProfileName">
                <UserRound size={15} /> {user.name?.split(' ')[0] || 'Profile'}
              </span>
            </NavLink>
            <button type="button" className="ghostBtn" onClick={signOut}>
              <LogOut size={17} /> Logout
            </button>
          </>
        )}
      </div>
    </nav>
  );
}
