const router = require('express').Router();
const User = require('../models/User');
const Tour = require('../models/Tour');
const { protect, allowRoles } = require('../middleware/auth');

router.use(protect, allowRoles('tourist'));

router.get('/', async (req, res) => {
  try {
    const user = await User.findById(req.user._id).populate({
      path: 'favorites',
      match: { status: 'active', isPublished: true, approvalStatus: 'approved' },
      populate: { path: 'guide', select: 'name image rating languages isApproved approvalStatus accountStatus' }
    });
    const favorites = (user?.favorites || []).filter(
      (tour) =>
        tour?.guide &&
        tour.guide.isApproved === true &&
        tour.guide.approvalStatus === 'approved' &&
        tour.guide.accountStatus === 'active'
    );
    res.json(favorites);
  } catch (error) {
    res.status(500).json({ message: error.message || 'Could not load favorites' });
  }
});

router.post('/:tourId', async (req, res) => {
  try {
    const tour = await Tour.findOne({
      _id: req.params.tourId,
      status: 'active',
      isPublished: true,
      approvalStatus: 'approved'
    }).populate('guide', 'isApproved approvalStatus accountStatus');
    if (
      !tour ||
      !tour.guide ||
      tour.guide.isApproved !== true ||
      tour.guide.approvalStatus !== 'approved' ||
      tour.guide.accountStatus !== 'active'
    ) {
      return res.status(404).json({ message: 'Tour not found' });
    }
    await User.findByIdAndUpdate(req.user._id, { $addToSet: { favorites: tour._id } });
    res.json({ message: 'Tour added to favorites' });
  } catch (error) {
    if (error?.name === 'CastError') return res.status(404).json({ message: 'Tour not found' });
    res.status(500).json({ message: error.message || 'Could not add favorite' });
  }
});

router.delete('/:tourId', async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.user._id, { $pull: { favorites: req.params.tourId } });
    res.json({ message: 'Tour removed from favorites' });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Could not remove favorite' });
  }
});

module.exports = router;
