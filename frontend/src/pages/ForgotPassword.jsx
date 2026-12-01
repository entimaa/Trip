import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { motion } from 'framer-motion';
import { ArrowLeft, CheckCircle2, KeyRound, Mail, RotateCcw, ShieldCheck } from 'lucide-react';
import { API, errorMessage, passwordRuleError } from '../utils/assets';
import PasswordField from '../components/PasswordField';

const CODE_LENGTH = 6;
const STEPS = ['Email', 'Code', 'New password'];

/**
 * Password recovery in three steps:
 *   1. email  → POST /auth/forgot-password      (sends a 6-digit code, 60 s resend cooldown)
 *   2. code   → POST /auth/verify-reset-code    (5 attempts, expires after 10 minutes)
 *   3. new pw → POST /auth/reset-password       (signs out every other session)
 * Also mounted on /reset-password so the link inside the email opens step 2 directly.
 */
export default function ForgotPassword({ startAtCode = false }) {
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const initialEmail = params.get('email') || location.state?.email || '';

  const [step, setStep] = useState(startAtCode && initialEmail ? 1 : 0);
  const [email, setEmail] = useState(initialEmail);
  const [digits, setDigits] = useState(Array(CODE_LENGTH).fill(''));
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [message, setMessage] = useState('');
  const [devCode, setDevCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [expiresAt, setExpiresAt] = useState(null);
  const [now, setNow] = useState(Date.now());
  const inputs = useRef([]);
  const code = digits.join('');

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
      setCooldown((value) => (value > 0 ? value - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (step === 1) inputs.current[0]?.focus();
  }, [step]);

  const secondsLeft = expiresAt ? Math.max(0, Math.round((expiresAt - now) / 1000)) : null;
  const expiryLabel = useMemo(
    () => (secondsLeft === null ? '' : `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`),
    [secondsLeft]
  );

  const requestCode = async (event) => {
    event?.preventDefault();
    if (cooldown > 0) return;
    setLoading(true);
    setError('');
    try {
      const { data } = await axios.post(`${API}/auth/forgot-password`, { email });
      setMessage(data.message);
      setCooldown(data.cooldownSeconds || 60);
      setExpiresAt(Date.now() + (data.expiresInMinutes || 10) * 60 * 1000);
      if (data.devCode) setDevCode(data.devCode);
      setDigits(Array(CODE_LENGTH).fill(''));
      setStep(1);
    } catch (err) {
      setError(errorMessage(err, 'Could not send the reset code'));
    } finally {
      setLoading(false);
    }
  };

  const setDigit = (index, value) => {
    let clean = value.replace(/\D/g, '');
    // Typing over a filled box: keep only the newly typed digit.
    if (clean.length === 2 && digits[index])
      clean = clean.startsWith(digits[index]) ? clean.slice(1) : clean.slice(0, 1);
    if (clean.length > 1) {
      // paste of the whole code
      const next = clean.slice(0, CODE_LENGTH).split('');
      setDigits(Array.from({ length: CODE_LENGTH }, (_, i) => next[i] || ''));
      inputs.current[Math.min(next.length, CODE_LENGTH) - 1]?.focus();
      return;
    }
    setDigits((list) => list.map((d, i) => (i === index ? clean : d)));
    if (clean && index < CODE_LENGTH - 1) inputs.current[index + 1]?.focus();
  };

  const onDigitKey = (index, event) => {
    if (event.key === 'Backspace' && !digits[index] && index > 0) inputs.current[index - 1]?.focus();
  };

  const verifyCode = async (event) => {
    event.preventDefault();
    if (code.length !== CODE_LENGTH) return setError('Enter all 6 digits');
    setLoading(true);
    setError('');
    try {
      const { data } = await axios.post(`${API}/auth/verify-reset-code`, { email, code });
      if (data.expiresAt) setExpiresAt(new Date(data.expiresAt).getTime());
      setMessage(data.message);
      setStep(2);
    } catch (err) {
      const reason = err.response?.data?.code;
      setError(errorMessage(err, 'Could not verify the code'));
      if (['TOO_MANY_ATTEMPTS', 'CODE_EXPIRED', 'NO_ACTIVE_CODE'].includes(reason))
        setDigits(Array(CODE_LENGTH).fill(''));
    } finally {
      setLoading(false);
    }
  };

  const savePassword = async (event) => {
    event.preventDefault();
    const rule = passwordRuleError(password);
    if (rule) return setError(rule);
    if (password !== confirm) return setError('Passwords do not match');
    setLoading(true);
    setError('');
    try {
      const { data } = await axios.post(`${API}/auth/reset-password`, { email, code, newPassword: password });
      setMessage(data.message);
      setStep(3);
      window.setTimeout(
        () =>
          navigate('/login', {
            replace: true,
            state: { email, notice: 'Password updated. Log in with your new password.' }
          }),
        2200
      );
    } catch (err) {
      const reason = err.response?.data?.code;
      setError(errorMessage(err, 'Could not reset password'));
      if (['TOO_MANY_ATTEMPTS', 'CODE_EXPIRED', 'NO_ACTIVE_CODE', 'WRONG_CODE'].includes(reason)) {
        setStep(1);
        setDigits(Array(CODE_LENGTH).fill(''));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="authPage">
      <motion.div className="glassForm resetCard" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}>
        <span className="eyebrow dark">Account recovery</span>
        <h2>{step === 3 ? 'All set!' : 'Reset your password'}</h2>

        {step < 3 && (
          <ol className="resetSteps" aria-label="Progress">
            {STEPS.map((label, index) => (
              <li key={label} className={index < step ? 'done' : index === step ? 'current' : ''}>
                <span>{index < step ? '✓' : index + 1}</span>
                {label}
              </li>
            ))}
          </ol>
        )}

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        {step === 0 && (
          <form onSubmit={requestCode}>
            <p className="muted">Enter the email of your TripStep account. We will send you a 6-digit code.</p>
            <label>
              <Mail size={18} />
              <input
                type="email"
                required
                autoFocus
                autoComplete="email"
                placeholder="Email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <button className="goldBtn full" disabled={loading}>
              <KeyRound size={18} />
              {loading ? 'Sending…' : 'Send reset code'}
            </button>
          </form>
        )}

        {step === 1 && (
          <form onSubmit={verifyCode}>
            {message && <p className="notice">{message}</p>}
            {devCode && (
              <div className="devCodeBox">
                <b>Demo mode</b>
                <p>
                  The email service is not configured on this computer, so your code is shown here:{' '}
                  <code>{devCode}</code>
                </p>
                <button type="button" className="textLink" onClick={() => setDigit(0, devCode)}>
                  Fill in the code
                </button>
              </div>
            )}
            <p className="muted">
              Code sent to <b>{email}</b> ·{' '}
              <button
                type="button"
                className="textLink"
                onClick={() => {
                  setStep(0);
                  setError('');
                  setDevCode('');
                }}
              >
                change email
              </button>
            </p>
            <div
              className="codeInputs"
              onPaste={(e) => {
                e.preventDefault();
                setDigit(0, e.clipboardData.getData('text'));
              }}
            >
              {digits.map((digit, index) => (
                <input
                  key={index}
                  ref={(el) => {
                    inputs.current[index] = el;
                  }}
                  inputMode="numeric"
                  autoComplete={index === 0 ? 'one-time-code' : 'off'}
                  maxLength={CODE_LENGTH}
                  aria-label={`Digit ${index + 1}`}
                  value={digit}
                  onChange={(e) => setDigit(index, e.target.value)}
                  onKeyDown={(e) => onDigitKey(index, e)}
                />
              ))}
            </div>
            {secondsLeft !== null && (
              <p className={`codeTimer ${secondsLeft < 60 ? 'urgent' : ''}`}>
                {secondsLeft > 0 ? `Code expires in ${expiryLabel}` : 'This code has expired — request a new one.'}
              </p>
            )}
            <button className="goldBtn full" disabled={loading || code.length !== CODE_LENGTH}>
              {loading ? 'Checking…' : 'Verify code'}
            </button>
            <button type="button" className="resendBtn" disabled={cooldown > 0 || loading} onClick={requestCode}>
              <RotateCcw size={16} /> {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
            </button>
            <p className="tinyHint">
              Didn’t get it? Check your spam folder. The code works once and is cancelled after 5 wrong attempts.
            </p>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={savePassword}>
            <p className="notice">
              <ShieldCheck size={16} /> Code verified. Choose a new password.
            </p>
            <PasswordField
              value={password}
              onChange={setPassword}
              placeholder="New password"
              autoComplete="new-password"
              showStrength
              autoFocus
            />
            <PasswordField
              value={confirm}
              onChange={setConfirm}
              placeholder="Confirm new password"
              autoComplete="new-password"
            />
            {confirm && password !== confirm && <p className="fieldHint error">Passwords do not match</p>}
            <button className="goldBtn full" disabled={loading}>
              {loading ? 'Saving…' : 'Update password'}
            </button>
            <p className="tinyHint">
              For your security, every other device signed in to this account will be signed out.
            </p>
          </form>
        )}

        {step === 3 && (
          <div className="resetDone">
            <CheckCircle2 size={56} />
            <p>{message}</p>
            <Link className="goldBtn full" to="/login" state={{ email }}>
              Go to login
            </Link>
          </div>
        )}

        {step < 3 && (
          <p className="muted backLink">
            <Link to="/login">
              <ArrowLeft size={15} /> Back to login
            </Link>
          </p>
        )}
      </motion.div>
    </main>
  );
}
