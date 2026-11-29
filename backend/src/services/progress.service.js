const mongoose = require('mongoose');
const Module = require('../models/module.model');
const Content = require('../models/content.model');
const Challenge = require('../models/challenge.model');
const Score = require('../models/score.model');
const ApiError = require('../utils/ApiError');

const countBy = (rows) => new Map(rows.map((r) => [String(r._id), r.n]));

// Progresso por módulo. Um módulo só é liberado quando o anterior está 100% concluído.
async function getModulesWithProgress(userId) {
  const modules = await Module.find({ published: true }).sort({ order: 1 }).lean();

  const [contents, challenges, done] = await Promise.all([
    Content.aggregate([{ $group: { _id: '$module', n: { $sum: 1 } } }]),
    Challenge.aggregate([{ $match: { published: true } }, { $group: { _id: '$module', n: { $sum: 1 } } }]),
    userId
      ? Score.aggregate([
          {
            $match: {
              user: new mongoose.Types.ObjectId(String(userId)),
              kind: { $in: ['content', 'quiz', 'mission'] },
            },
          },
          { $group: { _id: '$module', n: { $sum: 1 } } },
        ])
      : [],
  ]);

  const contentN = countBy(contents);
  const challengeN = countBy(challenges);
  const doneN = countBy(done);

  let previousComplete = true;
  return modules.map((m) => {
    const total = (contentN.get(String(m._id)) || 0) + (challengeN.get(String(m._id)) || 0);
    const completed = Math.min(doneN.get(String(m._id)) || 0, total);
    const percent = total ? Math.round((completed / total) * 100) : 0;
    const locked = !previousComplete;
    previousComplete = total > 0 && completed >= total;
    return {
      id: m._id,
      title: m.title,
      description: m.description,
      theme: m.theme,
      order: m.order,
      icon: m.icon,
      totalItems: total,
      completedItems: completed,
      percent,
      locked,
    };
  });
}

async function assertModuleUnlocked(user, moduleId) {
  if (user && user.role === 'admin') return;
  const list = await getModulesWithProgress(user && user._id);
  const mod = list.find((m) => String(m.id) === String(moduleId));
  if (!mod) throw ApiError.notFound('Módulo não encontrado.');
  if (mod.locked) throw ApiError.forbidden('Conclua o módulo anterior para liberar este.', 'MODULE_LOCKED');
}

module.exports = { getModulesWithProgress, assertModuleUnlocked };
