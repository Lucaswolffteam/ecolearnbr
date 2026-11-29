const Content = require('../models/content.model');
const Score = require('../models/score.model');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const progress = require('../services/progress.service');
const gamification = require('../services/gamification.service');

async function loadAccessible(req) {
  const content = await Content.findById(req.params.id);
  if (!content) throw ApiError.notFound('Conteúdo não encontrado.');
  await progress.assertModuleUnlocked(req.user, content.module);
  return content;
}

exports.get = asyncHandler(async (req, res) => {
  const content = await loadAccessible(req);
  const done = await Score.exists({ user: req.user._id, content: content._id });
  res.json({ content, completed: !!done });
});

// Marca leitura/vídeo como concluído e concede o XP (10 artigo/infográfico, 15 vídeo).
exports.complete = asyncHandler(async (req, res) => {
  const content = await loadAccessible(req);
  const reward = await gamification.awardXp({
    userId: req.user._id,
    moduleId: content.module,
    kind: 'content',
    contentId: content._id,
    xp: content.xpReward,
  });
  const streak = await gamification.touchStreak(req.user._id);
  res.json({ reward, streak });
});
