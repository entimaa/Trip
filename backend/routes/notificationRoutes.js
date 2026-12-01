const router = require('express').Router();
const Notification = require('../models/Notification');
const { protect } = require('../middleware/auth');
router.use(protect);
router.get('/', async (req, res) => {
  const items = await Notification.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(100);
  res.json(items);
});
router.put('/read-all', async (req, res) => {
  await Notification.updateMany({ user: req.user._id, read: false }, { read: true });
  res.json({ message: 'All notifications marked as read' });
});
router.put('/:id/read', async (req, res) => {
  const item = await Notification.findOneAndUpdate(
    { _id: req.params.id, user: req.user._id },
    { read: true },
    { new: true }
  );
  if (!item) return res.status(404).json({ message: 'Notification not found' });
  res.json(item);
});
module.exports = router;
