const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const User = require('../models/User');
const upload = require('../middleware/upload');
const { protect } = require('../middleware/auth');
const { rateLimit } = require('../middleware/security');
const { sendResetCodeEmail, sendWelcomeEmail, sendPasswordChangedEmail } = require('../utils/emailService');
const { normalizeEmail, isValidEmail, passwordProblem, cleanList } = require('../utils/validators');

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------
const RESET_CODE_MINUTES = 10; // a reset code is valid for 10 minutes
const RESET_RESEND_COOLDOWN = 60; // seconds between two "send code" requests
const RESET_MAX_ATTEMPTS = 5; // wrong guesses before the code is cancelled
const GENERIC_RESET_MESSAGE = `If an account exists for this email, a 6-digit code has been sent. It expires in ${RESET_CODE_MINUTES} minutes.`;

const forgotLimiter = rateLimit({
  name: 'auth-forgot',
  windowMs: 15 * 60 * 1000,
  max: 6,
  message: 'Too many reset requests. Please wait 15 minutes and try again.'
});
const resetLimiter = rateLimit({
  name: 'auth-reset',
  windowMs: 15 * 60 * 1000,
  max: 25,
  message: 'Too many attempts. Please wait 15 minutes and try again.'
});
const loginLimiter = rateLimit({
  name: 'auth-login',
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: 'Too many login attempts. Please wait 15 minutes and try again.'
});

const makeToken = (id) => jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '7d' });
const hashCode = (code) => crypto.createHash('sha256').update(String(code)).digest('hex');

function safeEqual(a, b) {
  const left = Buffer.from(String(a || ''));
  const right = Buffer.from(String(b || ''));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

const publicUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  phone: user.phone || '',
  image: user.image || '',
  role: user.role,
  isApproved: user.isApproved,
  approvalStatus: user.approvalStatus,
  accountStatus: user.accountStatus,
  rating: user.rating,
  reviewCount: user.reviewCount,
  touristRating: user.touristRating,
  touristReviewCount: user.touristReviewCount
});

// The development fallback shows the code on screen ONLY when the email could
// not be delivered and the server is not running in production. This keeps the
// feature demonstrable on a laptop without an email provider.
const canShowDevCode = () => process.env.NODE_ENV !== 'production' && process.env.SHOW_RESET_CODE_IN_DEV !== 'false';

// ---------------------------------------------------------------------------
// Register / login / current user
// ---------------------------------------------------------------------------
router.post('/register', async (req, res) => {
  try {
    const {
      role = 'tourist',
      phone = '',
      pricePerDay = 0,
      bio = '',
      image = '',
      coverImage = '',
      experienceYears = 0,
      gallery = []
    } = req.body;
    const name = String(req.body.name || '').trim();
    const normalizedEmail = normalizeEmail(req.body.email);
    const password = String(req.body.password || '');

    if (name.length < 2) return res.status(400).json({ message: 'Please enter your full name' });
    if (!isValidEmail(normalizedEmail)) return res.status(400).json({ message: 'Enter a valid email address' });
    const weak = passwordProblem(password);
    if (weak) return res.status(400).json({ message: weak });

    const exists = await User.exists({ email: normalizedEmail });
    if (exists) return res.status(409).json({ message: 'An account with this email already exists' });

    const safeRole = role === 'guide' ? 'guide' : 'tourist';
    const isGuide = safeRole === 'guide';
    const numericPrice = Number(pricePerDay || 0);
    const numericExperience = Number(experienceYears || 0);
    if (!Number.isFinite(numericPrice) || numericPrice < 0)
      return res.status(400).json({ message: 'Price per day must be a positive number' });
    if (!Number.isFinite(numericExperience) || numericExperience < 0 || numericExperience > 80)
      return res.status(400).json({ message: 'Experience years must be between 0 and 80' });

    const user = await User.create({
      name,
      email: normalizedEmail,
      password: await bcrypt.hash(password, 10),
      role: safeRole,
      phone: String(phone || '').trim(),
      languages: cleanList(req.body.languages),
      cities: cleanList(req.body.cities),
      pricePerDay: numericPrice,
      bio: String(bio || '').trim(),
      image: String(image || '').trim(),
      coverImage: String(coverImage || '').trim(),
      experienceYears: numericExperience,
      specialties: cleanList(req.body.specialties),
      gallery: cleanList(gallery, 20),
      isApproved: !isGuide,
      approvalStatus: isGuide ? 'pending' : 'approved',
      accountStatus: 'active'
    });

    sendWelcomeEmail(user).catch((emailError) => console.error('Welcome email failed:', emailError.message));
    res.status(201).json({ token: makeToken(user._id), user: publicUser(user) });
  } catch (err) {
    if (err?.code === 11000) return res.status(409).json({ message: 'An account with this email already exists' });
    res.status(500).json({ message: err.message || 'Could not create account' });
  }
});

router.post('/login', loginLimiter, async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const password = String(req.body.password || '');
    if (!email || !password) return res.status(400).json({ message: 'Email and password are required' });

    const user = await User.findOne({ email }).select('+password');
    const ok = user ? await bcrypt.compare(password, user.password) : false;
    if (!ok) return res.status(401).json({ code: 'INVALID_CREDENTIALS', message: 'Wrong email or password' });
    if (user.accountStatus === 'suspended' || user.accountStatus === 'banned') {
      return res
        .status(403)
        .json({ code: 'ACCOUNT_RESTRICTED', message: 'This account is currently restricted. Please contact support.' });
    }

    res.json({ token: makeToken(user._id), user: publicUser(user) });
  } catch (err) {
    res.status(500).json({ message: err.message || 'Login failed' });
  }
});

router.get('/me', protect, (req, res) => res.json({ user: publicUser(req.user) }));

// Basic account details for every role. Guides edit their public profile in /api/guides/me.
router.put('/me', protect, async (req, res) => {
  try {
    const updates = {};
    if (req.body.name !== undefined) {
      const name = String(req.body.name || '').trim();
      if (name.length < 2) return res.status(400).json({ message: 'Name is too short' });
      updates.name = name;
    }
    if (req.body.phone !== undefined)
      updates.phone = String(req.body.phone || '')
        .trim()
        .slice(0, 40);
    if (req.body.image !== undefined) updates.image = String(req.body.image || '').trim();

    if (req.user.role === 'guide' && (updates.name !== undefined || updates.image !== undefined)) {
      return res
        .status(400)
        .json({ message: 'Guides update their public name and photo from the guide profile form.' });
    }

    const user = await User.findByIdAndUpdate(req.user._id, updates, { new: true, runValidators: true });
    res.json({ user: publicUser(user), message: 'Profile updated' });
  } catch (err) {
    res.status(500).json({ message: err.message || 'Could not update profile' });
  }
});

// Upload a profile/cover image and return its public path.
router.post('/upload-image', protect, upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'Choose an image to upload' });
  res.status(201).json({ url: `/uploads/${req.file.filename}` });
});

// Change password while logged in. Returns a fresh token so this device stays signed in.
router.put('/change-password', protect, resetLimiter, async (req, res) => {
  try {
    const currentPassword = String(req.body.currentPassword || '');
    const newPassword = String(req.body.newPassword || '');
    const user = await User.findById(req.user._id).select('+password');
    if (!(await bcrypt.compare(currentPassword, user.password)))
      return res.status(400).json({ message: 'Current password is incorrect' });
    const weak = passwordProblem(newPassword);
    if (weak) return res.status(400).json({ message: weak });
    if (await bcrypt.compare(newPassword, user.password))
      return res.status(400).json({ message: 'The new password must be different from the current one' });

    user.password = await bcrypt.hash(newPassword, 10);
    user.passwordChangedAt = new Date();
    await user.save();
    sendPasswordChangedEmail(user).catch((e) => console.error('Password-changed email failed:', e.message));
    res.json({ message: 'Password changed successfully', token: makeToken(user._id), user: publicUser(user) });
  } catch (err) {
    res.status(500).json({ message: err.message || 'Could not change password' });
  }
});

// ---------------------------------------------------------------------------
// Forgot password — step 1: request a code
// ---------------------------------------------------------------------------
router.post('/forgot-password', forgotLimiter, async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    if (!isValidEmail(email)) return res.status(400).json({ message: 'Enter a valid email address' });

    const response = {
      message: GENERIC_RESET_MESSAGE,
      cooldownSeconds: RESET_RESEND_COOLDOWN,
      expiresInMinutes: RESET_CODE_MINUTES
    };
    const user = await User.findOne({ email }).select('+resetPasswordRequestedAt');

    // Same answer whether the account exists or not (prevents account discovery).
    if (!user || user.accountStatus !== 'active') return res.json(response);

    // Cooldown: silently ignore repeated clicks inside the cooldown window.
    const lastRequest = user.resetPasswordRequestedAt?.getTime() || 0;
    if (Date.now() - lastRequest < RESET_RESEND_COOLDOWN * 1000) return res.json(response);

    const code = String(crypto.randomInt(100000, 1000000));
    user.resetPasswordCodeHash = hashCode(code);
    user.resetPasswordExpires = new Date(Date.now() + RESET_CODE_MINUTES * 60 * 1000);
    user.resetPasswordAttempts = 0;
    user.resetPasswordRequestedAt = new Date();
    await user.save();

    let delivered = false;
    try {
      const result = await sendResetCodeEmail(user.email, user.name, code, RESET_CODE_MINUTES);
      delivered = !result?.skipped;
    } catch (emailError) {
      console.error('Reset email failed:', emailError.message);
    }

    if (!delivered) {
      console.warn(`[TripStep] Reset code for ${user.email} was not emailed. Code: ${code}`);
      if (canShowDevCode()) {
        response.devCode = code;
        response.devNotice =
          'Development mode: the email could not be delivered, so the code is shown here. This never happens in production.';
      }
    }
    res.json(response);
  } catch (err) {
    res.status(500).json({ message: 'Could not send reset code. Please try again.' });
  }
});

// Shared check used by the verify step and the final reset step.
async function checkResetCode(email, code) {
  if (!isValidEmail(email) || !/^\d{6}$/.test(code))
    return { status: 400, body: { code: 'INVALID_CODE', message: 'Enter the 6-digit code from the email' } };

  const user = await User.findOne({ email }).select(
    '+password +resetPasswordCodeHash +resetPasswordExpires +resetPasswordAttempts'
  );
  if (!user || !user.resetPasswordCodeHash || !user.resetPasswordExpires) {
    return {
      status: 400,
      body: { code: 'NO_ACTIVE_CODE', message: 'No active reset code. Please request a new one.' }
    };
  }
  if (user.resetPasswordExpires.getTime() < Date.now()) {
    return { status: 400, body: { code: 'CODE_EXPIRED', message: 'This code has expired. Please request a new one.' } };
  }
  if ((user.resetPasswordAttempts || 0) >= RESET_MAX_ATTEMPTS) {
    return {
      status: 429,
      body: { code: 'TOO_MANY_ATTEMPTS', message: 'Too many wrong attempts. Please request a new code.' }
    };
  }
  if (!safeEqual(user.resetPasswordCodeHash, hashCode(code))) {
    user.resetPasswordAttempts = (user.resetPasswordAttempts || 0) + 1;
    const attemptsLeft = Math.max(0, RESET_MAX_ATTEMPTS - user.resetPasswordAttempts);
    if (!attemptsLeft) {
      user.resetPasswordCodeHash = '';
      user.resetPasswordExpires = undefined;
    }
    await user.save();
    return {
      status: attemptsLeft ? 400 : 429,
      body: attemptsLeft
        ? {
            code: 'WRONG_CODE',
            attemptsLeft,
            message: `Incorrect code. ${attemptsLeft} attempt${attemptsLeft === 1 ? '' : 's'} left.`
          }
        : {
            code: 'TOO_MANY_ATTEMPTS',
            message: 'Too many wrong attempts. The code was cancelled — please request a new one.'
          }
    };
  }
  return { user };
}

// ---------------------------------------------------------------------------
// Forgot password — step 2: verify the code (does not consume it)
// ---------------------------------------------------------------------------
router.post('/verify-reset-code', resetLimiter, async (req, res) => {
  try {
    const result = await checkResetCode(normalizeEmail(req.body.email), String(req.body.code || '').trim());
    if (!result.user) return res.status(result.status).json(result.body);
    res.json({
      valid: true,
      expiresAt: result.user.resetPasswordExpires,
      message: 'Code verified. Choose your new password.'
    });
  } catch (err) {
    res.status(500).json({ message: 'Could not verify the code' });
  }
});

// ---------------------------------------------------------------------------
// Forgot password — step 3: set the new password
// ---------------------------------------------------------------------------
router.post('/reset-password', resetLimiter, async (req, res) => {
  try {
    const newPassword = String(req.body.newPassword || '');
    const weak = passwordProblem(newPassword);
    if (weak) return res.status(400).json({ code: 'WEAK_PASSWORD', message: weak });

    const result = await checkResetCode(normalizeEmail(req.body.email), String(req.body.code || '').trim());
    if (!result.user) return res.status(result.status).json(result.body);
    const { user } = result;

    if (await bcrypt.compare(newPassword, user.password)) {
      return res
        .status(400)
        .json({ code: 'SAME_PASSWORD', message: 'The new password must be different from your old password' });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    user.passwordChangedAt = new Date();
    user.resetPasswordCodeHash = '';
    user.resetPasswordExpires = undefined;
    user.resetPasswordAttempts = 0;
    await user.save();

    sendPasswordChangedEmail(user).catch((e) => console.error('Password-changed email failed:', e.message));
    res.json({
      message: 'Password updated successfully. You can now log in with your new password.',
      email: user.email
    });
  } catch (err) {
    res.status(500).json({ message: 'Could not reset password' });
  }
});

module.exports = router;
