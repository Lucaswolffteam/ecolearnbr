const Badge = require('../models/badge.model');
const asyncHandler = require('../utils/asyncHandler');

// Catálogo público de badges.
exports.list = asyncHandler(async (_req, res) => {
  const badges = await Badge.find().sort({ xpRequired: 1, streakRequired: 1 }).lean();
  res.json({ badges });
});
