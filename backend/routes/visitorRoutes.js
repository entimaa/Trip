const router = require('express').Router();
const crypto = require('crypto');
const Visitor = require('../models/Visitor');

router.post('/track', async (req, res) => {
  try {
    const raw = `${req.ip}|${req.headers['user-agent'] || ''}|${req.body.sessionId || ''}`;
    const visitorKey = crypto.createHash('sha256').update(raw).digest('hex');
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const exists = await Visitor.findOne({ visitorKey, visitedAt: { $gte: start } });
    if (!exists) await Visitor.create({ visitorKey, path: req.body.path || '/' });
    res.json({ tracked: true });
  } catch (error) {
    res.status(500).json({ message: 'Visitor tracking failed' });
  }
});

module.exports = router;
