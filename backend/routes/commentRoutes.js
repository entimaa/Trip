// Public comments on tours with reply threads (a small conversation under every comment).
const router = require('express').Router();
const mongoose = require('mongoose');
const Comment = require('../models/Comment');
const Tour = require('../models/Tour');
const Notification = require('../models/Notification');
const { protect, allowRoles } = require('../middleware/auth');
const { rateLimit } = require('../middleware/security');

const writeLimiter = rateLimit({
  name: 'comments',
  windowMs: 10 * 60 * 1000,
  max: 30,
  message: 'You are commenting too fast. Please wait a few minutes.'
});
const AUTHOR_FIELDS = 'name image role';

function shape(comment, guideId) {
  const author = comment.author || {};
  return {
    id: String(comment._id),
    parent: comment.parent ? String(comment.parent) : null,
    text: comment.isDeleted ? '' : comment.text,
    isDeleted: Boolean(comment.isDeleted),
    createdAt: comment.createdAt,
    editedAt: comment.editedAt || null,
    author: {
      id: author._id ? String(author._id) : null,
      name: author.name || 'Deleted user',
      image: author.image || '',
      role: comment.authorRole
    },
    isTourGuide: Boolean(guideId) && String(author._id) === String(guideId)
  };
}

const notify = (user, title, message, link) =>
  Notification.create({ user, title, message, link, type: 'info' }).catch(() => null);

// GET /api/comments/tour/:tourId
router.get('/tour/:tourId', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.tourId)) return res.status(404).json({ message: 'Tour not found' });
  const tour = await Tour.findById(req.params.tourId).select('guide');
  if (!tour) return res.status(404).json({ message: 'Tour not found' });
  const all = await Comment.find({ tour: tour._id }).populate('author', AUTHOR_FIELDS).sort({ createdAt: 1 }).lean();
  const replies = new Map();
  all
    .filter((c) => c.parent)
    .forEach((c) => {
      const key = String(c.parent);
      if (!replies.has(key)) replies.set(key, []);
      if (!c.isDeleted) replies.get(key).push(shape(c, tour.guide));
    });
  const threads = all
    .filter((c) => !c.parent)
    .map((c) => ({ ...shape(c, tour.guide), replies: replies.get(String(c._id)) || [] }))
    .filter((c) => !c.isDeleted || c.replies.length)
    .reverse(); // newest conversation first
  res.json({ count: all.filter((c) => !c.isDeleted).length, threads });
});

// POST /api/comments  { tourId, text, parentId? }
router.post('/', protect, writeLimiter, async (req, res) => {
  const text = String(req.body.text || '').trim();
  if (text.length < 2) return res.status(400).json({ message: 'Write at least 2 characters' });
  if (text.length > 1000) return res.status(400).json({ message: 'A comment can be up to 1000 characters' });
  if (!mongoose.isValidObjectId(req.body.tourId)) return res.status(400).json({ message: 'Invalid tour' });
  const tour = await Tour.findById(req.body.tourId).select('title guide');
  if (!tour) return res.status(404).json({ message: 'Tour not found' });

  let root = null;
  if (req.body.parentId) {
    if (!mongoose.isValidObjectId(req.body.parentId)) return res.status(400).json({ message: 'Invalid comment' });
    const parent = await Comment.findById(req.body.parentId);
    if (!parent || String(parent.tour) !== String(tour._id))
      return res.status(404).json({ message: 'The comment you reply to was not found' });
    root = parent.parent ? await Comment.findById(parent.parent) : parent; // replies always join the root thread
    if (!root || root.isDeleted) return res.status(409).json({ message: 'This conversation is closed' });
  }

  const comment = await Comment.create({
    tour: tour._id,
    author: req.user._id,
    authorRole: req.user.role,
    parent: root?._id || null,
    text
  });
  await comment.populate('author', AUTHOR_FIELDS);

  const link = `/tours/${tour._id}#comments`;
  const me = String(req.user._id);
  if (!root && String(tour.guide) !== me) {
    notify(
      tour.guide,
      'New question on your tour',
      `${req.user.name} commented on “${tour.title}”: ${text.slice(0, 120)}`,
      link
    );
  }
  if (root) {
    const targets = new Set([String(root.author), String(tour.guide)]);
    targets.delete(me);
    targets.forEach((user) =>
      notify(
        user,
        'New reply in a conversation',
        `${req.user.name} replied on “${tour.title}”: ${text.slice(0, 120)}`,
        link
      )
    );
  }
  res.status(201).json(shape(comment.toObject(), tour.guide));
});

// PUT /api/comments/:id — the author edits the text
router.put('/:id', protect, writeLimiter, async (req, res) => {
  const text = String(req.body.text || '').trim();
  if (text.length < 2 || text.length > 1000)
    return res.status(400).json({ message: 'A comment must be 2–1000 characters' });
  const comment = await Comment.findById(req.params.id);
  if (!comment || comment.isDeleted) return res.status(404).json({ message: 'Comment not found' });
  if (String(comment.author) !== String(req.user._id))
    return res.status(403).json({ message: 'You can edit only your own comments' });
  comment.text = text;
  comment.editedAt = new Date();
  await comment.save();
  const tour = await Tour.findById(comment.tour).select('guide');
  await comment.populate('author', AUTHOR_FIELDS);
  res.json(shape(comment.toObject(), tour?.guide));
});

// DELETE /api/comments/:id — the author or an administrator
router.delete('/:id', protect, async (req, res) => {
  const comment = await Comment.findById(req.params.id);
  if (!comment || comment.isDeleted) return res.status(404).json({ message: 'Comment not found' });
  if (req.user.role !== 'admin' && String(comment.author) !== String(req.user._id))
    return res.status(403).json({ message: 'You can delete only your own comments' });
  comment.isDeleted = true;
  await comment.save();
  res.json({ message: 'Comment deleted' });
});

// GET /api/comments/admin/latest — moderation list for administrators
router.get('/admin/latest', protect, allowRoles('admin'), async (_req, res) => {
  const items = await Comment.find({ isDeleted: false })
    .populate('author', 'name email role')
    .populate('tour', 'title')
    .sort({ createdAt: -1 })
    .limit(200)
    .lean();
  res.json(
    items.map((c) => ({
      id: String(c._id),
      text: c.text,
      createdAt: c.createdAt,
      isReply: Boolean(c.parent),
      author: c.author,
      tour: c.tour
    }))
  );
});

module.exports = router;
