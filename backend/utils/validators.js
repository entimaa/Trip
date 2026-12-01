// Shared input validation helpers used by auth, profile and contact routes.

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_MIN_LENGTH = 8;

function normalizeEmail(value) {
  return String(value || '')
    .trim()
    .toLowerCase();
}

function isValidEmail(value) {
  return EMAIL_PATTERN.test(normalizeEmail(value));
}

/**
 * Returns an error message when the password is too weak, otherwise null.
 * Applied to new passwords only (register, reset, change) so existing
 * accounts with older 6-character passwords can still log in.
 */
function passwordProblem(password) {
  const value = String(password || '');
  if (value.length < PASSWORD_MIN_LENGTH) return `Password must contain at least ${PASSWORD_MIN_LENGTH} characters`;
  if (value.length > 128) return 'Password is too long';
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) return 'Password must contain at least one letter and one number';
  return null;
}

function cleanList(value, maxItems = 30) {
  const input = Array.isArray(value) ? value : String(value || '').split(',');
  return [...new Set(input.map((item) => String(item || '').trim()).filter(Boolean))].slice(0, maxItems);
}

module.exports = { EMAIL_PATTERN, PASSWORD_MIN_LENGTH, normalizeEmail, isValidEmail, passwordProblem, cleanList };
