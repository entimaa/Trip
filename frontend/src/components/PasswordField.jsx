import { useState } from 'react';
import { Eye, EyeOff, LockKeyhole } from 'lucide-react';
import { passwordStrength } from '../utils/assets';

const labels = ['', 'Weak', 'Fair', 'Good', 'Strong'];

/** Password input with show/hide toggle and an optional strength meter. */
export default function PasswordField({
  value,
  onChange,
  placeholder = 'Password',
  showStrength = false,
  autoComplete = 'current-password',
  name,
  required = true,
  autoFocus = false
}) {
  const [visible, setVisible] = useState(false);
  const score = passwordStrength(value);
  return (
    <div className="passwordField">
      <label>
        <LockKeyhole size={18} />
        <input
          name={name}
          type={visible ? 'text' : 'password'}
          required={required}
          autoFocus={autoFocus}
          autoComplete={autoComplete}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          className="eyeBtn"
          aria-label={visible ? 'Hide password' : 'Show password'}
          onClick={() => setVisible((v) => !v)}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </label>
      {showStrength && value && (
        <div className={`strengthMeter s${score}`} aria-live="polite">
          <div>
            <i />
            <i />
            <i />
            <i />
          </div>
          <small>{labels[score]} · at least 8 characters with letters and numbers</small>
        </div>
      )}
    </div>
  );
}
