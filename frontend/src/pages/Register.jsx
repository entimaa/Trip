import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Compass, Mail, UserRound, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { errorMessage, passwordRuleError } from '../utils/assets';
import PasswordField from '../components/PasswordField';

const splitList = (value) =>
  value
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

export default function Register() {
  const [params] = useSearchParams();
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: params.get('role') === 'guide' ? 'guide' : 'tourist',
    phone: '',
    languages: '',
    cities: '',
    pricePerDay: '',
    experienceYears: '',
    bio: '',
    specialties: ''
  });
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { register } = useAuth();
  const navigate = useNavigate();

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });
  const set = (name) => (value) => setForm((f) => ({ ...f, [name]: value }));

  const submit = async (e) => {
    e.preventDefault();
    const rule = passwordRuleError(form.password);
    if (rule) return setError(rule);
    if (form.password !== confirm) return setError('Passwords do not match');
    setLoading(true);
    setError('');
    try {
      const user = await register({
        ...form,
        languages: splitList(form.languages),
        cities: splitList(form.cities),
        specialties: splitList(form.specialties),
        pricePerDay: Number(form.pricePerDay || 0),
        experienceYears: Number(form.experienceYears || 0)
      });
      navigate(user.role === 'guide' ? '/profile?welcome=1' : '/tours');
    } catch (err) {
      setError(errorMessage(err, 'Registration failed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="authPage">
      <motion.form
        className="glassForm wide"
        onSubmit={submit}
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <span className="eyebrow dark">Start your journey</span>
        <h2>Create Account</h2>
        <div className="roleSwitch" role="radiogroup" aria-label="Account type">
          <button
            type="button"
            role="radio"
            aria-checked={form.role === 'tourist'}
            className={form.role === 'tourist' ? 'active' : ''}
            onClick={() => setForm({ ...form, role: 'tourist' })}
          >
            <Users size={20} />
            <b>I am a traveler</b>
            <span>Book tours with local guides</span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={form.role === 'guide'}
            className={form.role === 'guide' ? 'active' : ''}
            onClick={() => setForm({ ...form, role: 'guide' })}
          >
            <Compass size={20} />
            <b>I am a guide</b>
            <span>Publish tours and receive requests</span>
          </button>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="twoCols">
          <label>
            <UserRound size={18} />
            <input
              required
              name="name"
              autoComplete="name"
              placeholder="Full name"
              value={form.name}
              onChange={change}
            />
          </label>
          <label>
            <Mail size={18} />
            <input
              required
              name="email"
              type="email"
              autoComplete="email"
              placeholder="Email"
              value={form.email}
              onChange={change}
            />
          </label>
        </div>
        <div className="twoCols">
          <PasswordField
            value={form.password}
            onChange={set('password')}
            placeholder="Password"
            autoComplete="new-password"
            showStrength
          />
          <PasswordField
            value={confirm}
            onChange={setConfirm}
            placeholder="Confirm password"
            autoComplete="new-password"
          />
        </div>
        {form.role === 'guide' && (
          <div className="guideBox">
            <p className="notice">
              After registration your guide profile is reviewed by an administrator. You can upload your photo from your
              profile page.
            </p>
            <input
              name="phone"
              placeholder="Contact phone e.g. +972 50 123 4567"
              value={form.phone}
              onChange={change}
            />
            <textarea
              name="bio"
              placeholder="Professional bio — who you are and what makes your tours special"
              value={form.bio}
              onChange={change}
            />
            <div className="twoCols">
              <input
                name="languages"
                placeholder="Languages: English, Arabic"
                value={form.languages}
                onChange={change}
              />
              <input name="cities" placeholder="Cities: Paris, Rome" value={form.cities} onChange={change} />
            </div>
            <div className="twoCols">
              <input
                name="pricePerDay"
                min="0"
                placeholder="Price per day (USD)"
                type="number"
                value={form.pricePerDay}
                onChange={change}
              />
              <input
                name="experienceYears"
                min="0"
                max="80"
                placeholder="Experience years"
                type="number"
                value={form.experienceYears}
                onChange={change}
              />
            </div>
            <input
              name="specialties"
              placeholder="Specialties: History, Food tours, Museums"
              value={form.specialties}
              onChange={change}
            />
          </div>
        )}
        <button className="goldBtn full" disabled={loading}>
          {loading ? 'Creating account…' : 'Create Account'}
        </button>
        <p className="muted">
          Already have an account? <Link to="/login">Log in</Link>
        </p>
      </motion.form>
    </main>
  );
}
