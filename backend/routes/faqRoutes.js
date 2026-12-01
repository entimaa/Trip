const router = require('express').Router();
const Faq = require('../models/Faq');
const { protect, allowRoles } = require('../middleware/auth');

const CATEGORIES = ['booking', 'discounts', 'payment', 'cancellation', 'guides', 'account'];

// Shown until the administrator adds their own questions.
const DEFAULT_FAQ = [
  [
    'booking',
    'How do I book a tour?',
    'Open a tour, press "Check dates", choose a green (available) day, tell us whether you are already in the city or arriving by flight, pick a meeting point and a time, then send the request. Sending a request is free.'
  ],
  [
    'booking',
    'What do the calendar colors mean?',
    'Green = available, orange = you already sent a request for that day, red = booked by another traveler, gray = closed by the guide.'
  ],
  [
    'booking',
    'I arrive by flight. How is the meeting time calculated?',
    'Earliest safe meeting = landing time + the guide’s airport buffer + the travel time from the airport to the meeting point you chose. Times that are too early are hidden automatically.'
  ],
  [
    'booking',
    'What happens after I send a request?',
    'The guide accepts your time, suggests another time or declines. If a new time is suggested you can accept it or keep your original request. You only pay after both sides agree.'
  ],
  [
    'discounts',
    'How does the group discount work?',
    'The more travelers in one booking, the lower the price. The current tiers are shown on this page and in the booking form, for example 4+ travelers 5 % off and 6+ travelers 10 % off.'
  ],
  [
    'discounts',
    'What are TripStep campaigns?',
    'From time to time TripStep runs limited-time discounts on all tours or on selected tours. Tours with an active campaign show a red badge with the percentage and the campaign note.'
  ],
  [
    'discounts',
    'Can I combine a group discount with a campaign?',
    'Yes. The group discount is applied first and the campaign is applied to the remaining amount. The combined discount is capped at 60 %.'
  ],
  [
    'discounts',
    'When is the discount applied?',
    'At the moment you send the request. The price you see in the summary is saved with your booking, so it does not change even if the campaign ends before you pay.'
  ],
  [
    'payment',
    'When do I pay?',
    'Only after the meeting time is agreed. You then have 24 hours to pay; the date is reserved for you during that time.'
  ],
  [
    'payment',
    'What if I do not pay within 24 hours?',
    'The booking changes to "Payment expired" and the date becomes available to other travelers again. You can send a new request.'
  ],
  [
    'payment',
    'Is my card stored?',
    'No. Payments in this project are a demo: the card is only validated and just the last 4 digits are kept for your receipt.'
  ],
  [
    'cancellation',
    'Can I cancel and get a refund?',
    '72 hours or more before the trip: full refund. 48–72 h: 80 %. 24–48 h: 50 %. Less than 24 h: no refund. The exact amount is shown before you confirm the cancellation.'
  ],
  [
    'guides',
    'How do I become a guide?',
    'Create an account and choose "I am a guide". An administrator reviews your profile; after approval you can publish tours and receive requests.'
  ],
  ['guides', 'When does the traveler see my phone number?', 'Only after a successful payment for a booking with you.'],
  [
    'account',
    'I forgot my password. What do I do?',
    'Use "Forgot password" on the login page. We email you a 6-digit code that is valid for 10 minutes.'
  ]
].map(([category, question, answer], order) => ({
  _id: `default-${order}`,
  category,
  question,
  answer,
  order,
  published: true,
  isDefault: true
}));

router.get('/', async (_req, res) => {
  const items = await Faq.find({ published: true }).sort({ category: 1, order: 1, createdAt: 1 }).lean();
  res.json(items.length ? items : DEFAULT_FAQ);
});

router.get('/all', protect, allowRoles('admin'), async (_req, res) => {
  const items = await Faq.find().sort({ category: 1, order: 1, createdAt: 1 }).lean();
  res.json({ items, defaults: items.length ? [] : DEFAULT_FAQ });
});

function clean(body) {
  const question = String(body.question || '').trim();
  const answer = String(body.answer || '').trim();
  if (question.length < 5) return { error: 'The question is too short' };
  if (answer.length < 5) return { error: 'The answer is too short' };
  return {
    value: {
      question,
      answer,
      category: CATEGORIES.includes(body.category) ? body.category : 'booking',
      order: Number(body.order) || 0,
      published: body.published !== false
    }
  };
}

router.post('/', protect, allowRoles('admin'), async (req, res) => {
  const { error, value } = clean(req.body);
  if (error) return res.status(400).json({ message: error });
  res.status(201).json(await Faq.create(value));
});

// Copies the built-in questions into the database so the admin can edit them.
router.post('/import-defaults', protect, allowRoles('admin'), async (_req, res) => {
  if (await Faq.exists({})) return res.status(409).json({ message: 'Questions already exist' });
  await Faq.insertMany(
    DEFAULT_FAQ.map(({ category, question, answer, order }) => ({ category, question, answer, order }))
  );
  res.status(201).json(await Faq.find().sort({ category: 1, order: 1 }));
});

router.put('/:id', protect, allowRoles('admin'), async (req, res) => {
  const { error, value } = clean(req.body);
  if (error) return res.status(400).json({ message: error });
  const item = await Faq.findByIdAndUpdate(req.params.id, value, { new: true });
  if (!item) return res.status(404).json({ message: 'Question not found' });
  res.json(item);
});

router.delete('/:id', protect, allowRoles('admin'), async (req, res) => {
  const item = await Faq.findByIdAndDelete(req.params.id);
  if (!item) return res.status(404).json({ message: 'Question not found' });
  res.json({ message: 'Question deleted' });
});

module.exports = router;
