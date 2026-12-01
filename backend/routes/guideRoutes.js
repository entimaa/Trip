const router = require('express').Router();
const User = require('../models/User');
const { protect, allowRoles } = require('../middleware/auth');
const { cleanList } = require('../utils/validators');

// Private contact details (email/phone) stay hidden until a tourist pays for a booking.
const PUBLIC_GUIDE_FIELDS =
  'name image coverImage bio languages cities specialties gallery pricePerDay experienceYears rating reviewCount role isApproved approvalStatus createdAt';

router.get('/', async (_req, res) => {
  try {
    const guides = await User.find({
      role: 'guide',
      isApproved: true,
      approvalStatus: 'approved',
      accountStatus: 'active'
    }).select(PUBLIC_GUIDE_FIELDS);
    res.json(guides);
  } catch (error) {
    res.status(500).json({ message: error.message || 'Could not load guides' });
  }
});

router.get('/me', protect, allowRoles('guide'), async (req, res) => {
  try {
    const guide = await User.findById(req.user._id);
    if (!guide) return res.status(404).json({ message: 'Guide not found' });
    res.json(guide);
  } catch (error) {
    res.status(500).json({ message: error.message || 'Could not load guide profile' });
  }
});

router.put('/me', protect, allowRoles('guide'), async (req, res) => {
  try {
    const updates = {};
    const stringFields = ['name', 'phone', 'image', 'coverImage', 'bio'];
    stringFields.forEach((field) => {
      if (req.body[field] !== undefined) updates[field] = String(req.body[field] || '').trim();
    });

    ['languages', 'cities', 'specialties', 'gallery'].forEach((field) => {
      if (req.body[field] !== undefined) updates[field] = cleanList(req.body[field], field === 'gallery' ? 20 : 30);
    });

    if (req.body.pricePerDay !== undefined) {
      const value = Number(req.body.pricePerDay);
      if (!Number.isFinite(value) || value < 0)
        return res.status(400).json({ message: 'Price per day must be a positive number' });
      updates.pricePerDay = value;
    }
    if (req.body.experienceYears !== undefined) {
      const value = Number(req.body.experienceYears);
      if (!Number.isFinite(value) || value < 0 || value > 80)
        return res.status(400).json({ message: 'Experience years must be between 0 and 80' });
      updates.experienceYears = value;
    }
    if (updates.name !== undefined && updates.name.length < 2)
      return res.status(400).json({ message: 'Name is too short' });

    const publicProfileFields = [
      'name',
      'image',
      'coverImage',
      'bio',
      'languages',
      'cities',
      'pricePerDay',
      'experienceYears',
      'specialties',
      'gallery'
    ];
    const changesPublicProfile = publicProfileFields.some((field) => req.body[field] !== undefined);
    if (changesPublicProfile) {
      updates.isApproved = false;
      updates.approvalStatus = 'pending';
    }

    const guide = await User.findByIdAndUpdate(req.user._id, updates, { new: true, runValidators: true });
    if (!guide) return res.status(404).json({ message: 'Guide not found' });
    res.json(guide);
  } catch (error) {
    res.status(500).json({ message: error.message || 'Could not update guide profile' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const guide = await User.findOne({
      _id: req.params.id,
      role: 'guide',
      isApproved: true,
      approvalStatus: 'approved',
      accountStatus: 'active'
    }).select(PUBLIC_GUIDE_FIELDS);
    if (!guide) return res.status(404).json({ message: 'Guide not found' });
    res.json(guide);
  } catch (error) {
    if (error?.name === 'CastError') return res.status(404).json({ message: 'Guide not found' });
    res.status(500).json({ message: error.message || 'Could not load guide' });
  }
});

module.exports = router;
