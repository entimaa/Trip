// Admin management of discounts: group tiers + promotion campaigns.
const router = require('express').Router();
const mongoose = require('mongoose');
const Discount = require('../models/Discount');
const Tour = require('../models/Tour');
const AuditLog = require('../models/AuditLog');
const { protect, allowRoles } = require('../middleware/auth');
const { getGroupSettings, saveGroupSettings } = require('../utils/pricing');

router.use(protect, allowRoles('admin'));

const audit = (req, action, targetId, summary, metadata = {}) =>
  AuditLog.create({
    actor: req.user._id,
    action,
    targetType: 'Discount',
    targetId,
    summary,
    metadata,
    ip: req.ip
  }).catch(() => null);

async function cleanCampaign(body) {
  const title = String(body.title || '').trim();
  const note = String(body.note || '').trim();
  const percent = Number(body.percent);
  const scope = body.scope === 'tours' ? 'tours' : 'all';
  const startsAt = new Date(body.startsAt);
  const endsAt = new Date(body.endsAt);
  if (title.length < 3) return { error: 'Give the discount a title (at least 3 characters)' };
  if (note.length > 500) return { error: 'The note can be up to 500 characters' };
  if (!Number.isFinite(percent) || percent < 1 || percent > 90)
    return { error: 'The percentage must be between 1 and 90' };
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()))
    return { error: 'Choose a start and an end date' };
  if (endsAt <= startsAt) return { error: 'The end date must be after the start date' };
  let tours = [];
  if (scope === 'tours') {
    tours = (Array.isArray(body.tours) ? body.tours : []).filter((id) => mongoose.isValidObjectId(id));
    if (!tours.length) return { error: 'Choose at least one tour, or apply the discount to all tours' };
    const found = await Tour.countDocuments({ _id: { $in: tours } });
    if (found !== tours.length) return { error: 'One of the selected tours does not exist' };
  }
  const recurrence = body.recurrence === 'monthly' ? 'monthly' : 'none';
  let monthDayFrom;
  let monthDayTo;
  if (recurrence === 'monthly') {
    monthDayFrom = Math.round(Number(body.monthDayFrom));
    monthDayTo = Math.round(Number(body.monthDayTo));
    if (!(monthDayFrom >= 1 && monthDayFrom <= 31 && monthDayTo >= 1 && monthDayTo <= 31))
      return { error: 'Choose the days of the month (1–31)' };
    if (monthDayTo < monthDayFrom) return { error: 'The last day must be after the first day' };
  }
  const theme = ['crimson', 'midnight', 'sunset'].includes(body.theme) ? body.theme : 'crimson';
  return {
    value: {
      recurrence,
      monthDayFrom,
      monthDayTo,
      theme,
      title,
      note,
      percent: Math.round(percent * 100) / 100,
      scope,
      tours,
      startsAt,
      endsAt,
      active: body.active !== false
    }
  };
}

router.get('/group', async (_req, res) => res.json(await getGroupSettings()));

router.put('/group', async (req, res) => {
  const saved = await saveGroupSettings({ enabled: req.body.enabled, tiers: req.body.tiers }, req.user._id);
  await audit(
    req,
    'GROUP_DISCOUNTS_UPDATED',
    undefined,
    `Group discounts ${saved.enabled ? 'on' : 'off'}: ${saved.tiers.map((t) => `${t.minTravelers}+ → ${t.percent}%`).join(', ') || 'none'}`
  );
  res.json(saved);
});

router.get('/', async (_req, res) => {
  res.json(await Discount.find().populate('tours', 'title city').sort({ startsAt: -1 }));
});

router.post('/', async (req, res) => {
  const { error, value } = await cleanCampaign(req.body);
  if (error) return res.status(400).json({ message: error });
  const discount = await Discount.create({ ...value, createdBy: req.user._id });
  await audit(req, 'DISCOUNT_CREATED', discount._id, `${discount.title} (${discount.percent}%)`);
  res.status(201).json(await discount.populate('tours', 'title city'));
});

router.put('/:id', async (req, res) => {
  const { error, value } = await cleanCampaign(req.body);
  if (error) return res.status(400).json({ message: error });
  const discount = await Discount.findByIdAndUpdate(req.params.id, value, { new: true, runValidators: true }).populate(
    'tours',
    'title city'
  );
  if (!discount) return res.status(404).json({ message: 'Discount not found' });
  await audit(req, 'DISCOUNT_UPDATED', discount._id, `${discount.title} (${discount.percent}%)`);
  res.json(discount);
});

router.delete('/:id', async (req, res) => {
  const discount = await Discount.findByIdAndDelete(req.params.id);
  if (!discount) return res.status(404).json({ message: 'Discount not found' });
  await audit(req, 'DISCOUNT_DELETED', discount._id, discount.title);
  res.json({ message: 'Discount deleted. Existing booking prices are not changed.' });
});

module.exports = router;
