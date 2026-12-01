import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Mail } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../utils/assets';
import PasswordField from '../components/PasswordField';

const homeFor = (role) => (role === 'admin' ? '/admin' : role === 'guide' ? '/guide' : '/tours');

export default function Login() {
  const location = useLocation();
  const [params] = useSearchParams();
  const [email, setEmail] = useState(location.state?.email || '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  const notice =
    location.state?.notice || (params.get('expired') ? 'Your session has expired. Please log in again.' : '');

  const submit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const user = await login(email, password);
      const next = params.get('next');
      navigate(next && next.startsWith('/') && !next.startsWith('//') ? next : homeFor(user.role), { replace: true });
    } catch (err) {
      setError(errorMessage(err, 'Login failed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="authPage">
      <motion.form
        className="glassForm"
        onSubmit={submit}
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <span className="eyebrow dark">Welcome back</span>
        <h2>Login to TripStep</h2>
        {notice && <p className="notice">{notice}</p>}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <label>
          <Mail size={18} />
          <input
            placeholder="Email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <PasswordField value={password} onChange={setPassword} />
        <div className="authHelpers">
          <Link to="/forgot-password" state={{ email }}>
            Forgot password?
          </Link>
        </div>
        <button className="goldBtn full" disabled={loading}>
          {loading ? 'Signing in…' : 'Login'}
        </button>
        <p className="muted">
          No account? <Link to="/register">Create one</Link>
        </p>
      </motion.form>
    </main>
  );
}
