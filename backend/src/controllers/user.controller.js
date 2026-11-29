const User = require('../models/user.model');
const Badge = require('../models/badge.model');
const Score = require('../models/score.model');
const asyncHandler = require('../utils/asyncHandler');
const progress = require('../services/progress.service');
const { LEVEL_XP } = require('../utils/constants');
const { levelFromXp, xpIntoLevel } = require('../utils/gamification');

// RF07: painel de progresso individual.
exports.progress = asyncHandler(async (req, res) => {
  const user = req.user;
  const modules = await progress.getModulesWithProgress(user._id);
  const into = xpIntoLevel(user.totalXp);
  res.json({
    level: {
      current: levelFromXp(user.totalXp),
      totalXp: user.totalXp,
      xpIntoLevel: into,
      xpToNextLevel: LEVEL_XP - into,
      levelSize: LEVEL_XP,
    },
    streak: user.streak,
    modules,
  });
});

exports.badges = asyncHandler(async (req, res) => {
  const all = await Badge.find().sort({ xpRequired: 1, streakRequired: 1 }).lean();
  const owned = new Map((req.user.badges || []).map((b) => [String(b.badge), b.unlockedAt]));
  res.json({
    badges: all.map((b) => ({ ...b, unlocked: owned.has(String(b._id)), unlockedAt: owned.get(String(b._id)) || null })),
  });
});

exports.history = asyncHandler(async (req, res) => {
  const { page, limit } = req.query;
  const filter = { user: req.user._id };
  const [items, total] = await Promise.all([
    Score.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('content', 'title type')
      .populate('challenge', 'title type')
      .lean(),
    Score.countDocuments(filter),
  ]);
  res.json({ page, limit, total, items });
});

exports.updateMe = asyncHandler(async (req, res) => {
  const user = await User.findByIdAndUpdate(req.user._id, { $set: req.body }, { new: true, runValidators: true });
  res.json({ user });
});
