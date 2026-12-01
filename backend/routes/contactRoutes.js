const router = require('express').Router();
const ContactMessage = require('../models/ContactMessage');
const { protect, allowRoles } = require('../middleware/auth');

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

router.post('/', async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '')
      .trim()
      .toLowerCase();
    const subject = String(req.body.subject || '').trim();
    const message = String(req.body.message || '').trim();
    if (name.length < 2 || !emailPattern.test(email) || subject.length < 2 || message.length < 5) {
      return res.status(400).json({ message: 'Please complete all contact fields correctly' });
    }
    const item = await ContactMessage.create({ name, email, subject, message });
    res.status(201).json({ message: 'Your message was sent successfully', id: item._id });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Could not send message' });
  }
});

router.get('/', protect, allowRoles('admin'), async (_req, res) => {
  try {
    res.json(await ContactMessage.find().sort({ createdAt: -1 }));
  } catch (error) {
    res.status(500).json({ message: error.message || 'Could not load messages' });
  }
});

router.put('/:id/status', protect, allowRoles('admin'), async (req, res) => {
  try {
    const item = await ContactMessage.findByIdAndUpdate(
      req.params.id,
      { status: req.body.status },
      { new: true, runValidators: true }
    );
    if (!item) return res.status(404).json({ message: 'Message not found' });
    res.json(item);
  } catch (error) {
    res.status(400).json({ message: error.message || 'Could not update message' });
  }
});

module.exports = router;
