const Review = require('../models/Review');
const User = require('../models/User');

async function recomputeGuideRating(guideId) {
  if (!guideId) return { rating: 0, reviewCount: 0 };
  const result = await Review.aggregate([
    { $match: { guide: guideId, authorRole: 'tourist', isPublic: true } },
    { $group: { _id: '$guide', rating: { $avg: '$rating' }, reviewCount: { $sum: 1 } } }
  ]);
  const rating = Number((result[0]?.rating || 0).toFixed(1));
  const reviewCount = Number(result[0]?.reviewCount || 0);
  await User.findByIdAndUpdate(guideId, { rating, reviewCount });
  return { rating, reviewCount };
}

module.exports = { recomputeGuideRating };
