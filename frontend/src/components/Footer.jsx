import { Link } from 'react-router-dom';
import { Mail, MapPin, ShieldCheck } from 'lucide-react';
import logo from '../assets/logo.svg';

export default function Footer() {
  return (
    <footer className="siteFooter">
      <div className="footerGrid">
        <div className="footerBrand">
          <img src={logo} alt="TripStep" />
          <p>Trusted local guides, live availability and smart meeting plans — so every trip starts on time.</p>
          <span>
            <ShieldCheck size={16} /> Pay only after your guide accepts
          </span>
        </div>
        <div>
          <h4>Explore</h4>
          <Link to="/tours">All tours</Link>
          <Link to="/#how-it-works">How it works</Link>
          <Link to="/register">Become a guide</Link>
        </div>
        <div>
          <h4>Account</h4>
          <Link to="/login">Log in</Link>
          <Link to="/register">Create account</Link>
          <Link to="/forgot-password">Forgot password</Link>
        </div>
        <div>
          <h4>Support</h4>
          <Link to="/faq">FAQ</Link>
          <Link to="/contact">
            <Mail size={15} /> Contact us
          </Link>
          <span>
            <MapPin size={15} /> Graduation project · {new Date().getFullYear()}
          </span>
        </div>
      </div>
      <div className="footerBottom">
        <span>© {new Date().getFullYear()} TripStep. All rights reserved.</span>
        <span>Demo payments only — no real card is charged.</span>
      </div>
    </footer>
  );
}
