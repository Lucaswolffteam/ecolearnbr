const Module = require('../models/module.model');
const Content = require('../models/content.model');
const Challenge = require('../models/challenge.model');
const Score = require('../models/score.model');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const progress = require('../services/progress.service');

// Lista os módulos com progresso (visitantes veem tudo a 0%, só o 1º módulo liberado).
exports.list = asyncHandler(async (req, res) => {
  const modules = await progress.getModulesWithProgress(req.user && req.user._id);
  res.json({ modules });
});

// Detalhe do módulo: conteúdos e desafios, com marcação do que o usuário já concluiu.
exports.get = asyncHandler(async (req, res) => {
  const mod = await Module.findOne({ _id: req.params.id, published: true }).lean();
  if (!mod) throw ApiError.notFound('Módulo não encontrado.');
  await progress.assertModuleUnlocked(req.user, mod._id);

  const [contents, challenges, scores] = await Promise.all([
    Content.find({ module: mod._id }).sort({ order: 1 }).select('-body').lean(),
    Challenge.find({ module: mod._id, published: true }).sort({ order: 1 }).lean(),
    req.user
      ? Score.find({ user: req.user._id, module: mod._id, kind: { $in: ['content', 'quiz', 'mission'] } })
          .select('content challenge')
          .lean()
      : [],
  ]);

  const doneContent = new Set(scores.filter((s) => s.content).map((s) => String(s.content)));
  const doneChallenge = new Set(scores.filter((s) => s.challenge).map((s) => String(s.challenge)));

  res.json({
    module: mod,
    contents: contents.map((c) => ({ ...c, completed: doneContent.has(String(c._id)) })),
    challenges: challenges.map((c) => ({
      ...c,
      completed: doneChallenge.has(String(c._id)),
      locked: !!c.prerequisite && !doneChallenge.has(String(c.prerequisite)),
    })),
  });
});
