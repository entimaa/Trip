// Shared helpers for API URLs, uploaded media and formatting.
export const API = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export const FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1529156069898-49953e39b3ac?auto=format&fit=crop&w=1200&q=80';

/** Turns "/uploads/x.jpg" into an absolute URL on the API server. */
export function assetUrl(path) {
  if (!path) return '';
  if (/^https?:|^data:|^blob:/.test(path)) return path;
  try {
    const origin = new URL(API, window.location.origin).origin;
    return `${origin}${path.startsWith('/') ? path : `/${path}`}`;
  } catch {
    return path;
  }
}

export const imageOrFallback = (path, fallback = FALLBACK_IMAGE) => (path ? assetUrl(path) : fallback);

export const money = (value) => `$${Number(value || 0).toFixed(2)}`;

export const errorMessage = (error, fallback = 'Something went wrong') =>
  error?.response?.data?.message || error?.message || fallback;

/** A guide is "verified" only after an administrator approved the profile. */
export const isVerifiedGuide = (guide) =>
  Boolean(guide) && (guide.approvalStatus === 'approved' || (guide.isApproved === true && !guide.approvalStatus));

/** Simple password strength score from 0 (empty) to 4 (strong). */
export function passwordStrength(password = '') {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Za-z]/.test(password) && /\d/.test(password)) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password) || password.length >= 12) score += 1;
  return password ? Math.max(1, score) : 0;
}

export const passwordRuleError = (password = '') => {
  if (password.length < 8) return 'Password must contain at least 8 characters';
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password))
    return 'Password must contain at least one letter and one number';
  return '';
};
