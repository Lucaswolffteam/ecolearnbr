const User = require('../models/user.model');
const Score = require('../models/score.model');
const Answer = require('../models/answer.model');
const Module = require('../models/module.model');
const Challenge = require('../models/challenge.model');
const Question = require('../models/question.model');

// Relatório gerencial do painel administrativo (RF09).
async function overview() {
  const since7 = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [totalUsers, newUsers7d, active7d, xpAgg, byKind, byModule, modules] = await Promise.all([
    User.countDocuments({ role: 'user' }),
    User.countDocuments({ role: 'user', createdAt: { $gte: since7 } }),
    User.countDocuments({ role: 'user', lastLoginAt: { $gte: since7 } }),
    User.aggregate([
      { $match: { role: 'user' } },
      { $group: { _id: null, totalXp: { $sum: '$totalXp' }, avgLevel: { $avg: '$level' }, maxStreak: { $max: '$streak.longest' } } },
    ]),
    Score.aggregate([{ $group: { _id: '$kind', count: { $sum: 1 }, xp: { $sum: '$xp' } } }]),
    Score.aggregate([
      { $match: { module: { $ne: null } } },
      { $group: { _id: { module: '$module', user: '$user' } } },
      { $group: { _id: '$_id.module', usersStarted: { $sum: 1 } } },
    ]),
    Module.find().sort({ order: 1 }).select('title order').lean(),
  ]);

  const startedBy = new Map(byModule.map((m) => [String(m._id), m.usersStarted]));
  return {
    users: { total: totalUsers, newLast7d: newUsers7d, activeLast7d: active7d },
    xp: {
      total: (xpAgg[0] && xpAgg[0].totalXp) || 0,
      averageLevel: xpAgg[0] ? Math.round(xpAgg[0].avgLevel * 100) / 100 : 0,
      longestStreak: (xpAgg[0] && xpAgg[0].maxStreak) || 0,
    },
    activity: byKind.map((k) => ({ kind: k._id, count: k.count, xp: k.xp })),
    modules: modules.map((m) => ({
      id: m._id,
      title: m.title,
      order: m.order,
      usersStarted: startedBy.get(String(m._id)) || 0,
    })),
  };
}

// Desempenho por desafio e questões mais erradas (apoia a revisão do conteúdo).
async function challenges() {
  const [attempts, passes, qStats, challengeList] = await Promise.all([
    Answer.aggregate([
      { $group: { _id: { challenge: '$challenge', user: '$user' }, attempts: { $addToSet: '$attempt' } } },
      { $group: { _id: '$_id.challenge', users: { $sum: 1 }, attempts: { $sum: { $size: '$attempts' } } } },
    ]),
    Score.aggregate([{ $match: { kind: 'quiz' } }, { $group: { _id: '$challenge', passed: { $sum: 1 } } }]),
    Answer.aggregate([
      { $group: { _id: '$question', total: { $sum: 1 }, wrong: { $sum: { $cond: ['$isCorrect', 0, 1] } } } },
      { $match: { total: { $gte: 1 } } },
      { $addFields: { errorRate: { $divide: ['$wrong', '$total'] } } },
      { $sort: { errorRate: -1, total: -1 } },
      { $limit: 10 },
    ]),
    Challenge.find({ type: 'quiz' }).select('title module').lean(),
  ]);

  const attemptBy = new Map(attempts.map((a) => [String(a._id), a]));
  const passedBy = new Map(passes.map((p) => [String(p._id), p.passed]));
  const questions = await Question.find({ _id: { $in: qStats.map((q) => q._id) } }).select('statement challenge').lean();
  const qById = new Map(questions.map((q) => [String(q._id), q]));

  return {
    quizzes: challengeList.map((c) => {
      const a = attemptBy.get(String(c._id));
      const users = a ? a.users : 0;
      const passed = passedBy.get(String(c._id)) || 0;
      return {
        id: c._id,
        title: c.title,
        usersAttempted: users,
        totalAttempts: a ? a.attempts : 0,
        usersPassed: passed,
        passRatePercent: users ? Math.round((passed / users) * 1000) / 10 : null,
      };
    }),
    hardestQuestions: qStats.map((s) => ({
      questionId: s._id,
      statement: (qById.get(String(s._id)) || {}).statement || '(removida)',
      answers: s.total,
      errorRatePercent: Math.round(s.errorRate * 1000) / 10,
    })),
  };
}

module.exports = { overview, challenges };
