// Quiz gamificado com as regras do site (utils/quizRules.js). O estado do usuário é derivado da coleção
// Score (idempotente por índices únicos), e o ranking existente continua somando os mesmos lançamentos.
const User = require('../models/user.model');
const Score = require('../models/score.model');
const Module = require('../models/module.model');
const Challenge = require('../models/challenge.model');
const Question = require('../models/question.model');
const QuizSession = require('../models/quizSession.model');
const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');
const rules = require('../utils/quizRules');
const ranking = require('./ranking.service');
const notifications = require('./notification.service');
const rankingSocket = require('../sockets/ranking.socket');

const shuffle = (a) => {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};

// Reconstrói {xp, answered, passed, ach, perfect} a partir do banco.
async function loadState(user) {
  const rows = await Score.find({ user: user._id, kind: { $in: ['answer', 'achievement'] } })
    .select('kind questionKey achievementId')
    .lean();
  const state = rules.emptyState();
  state.xp = user.totalXp || 0;
  for (const r of rows) {
    if (r.kind === 'answer' && r.questionKey) state.answered.push(r.questionKey);
    if (r.kind === 'achievement' && r.achievementId && !state.ach.includes(r.achievementId)) {
      state.ach.push(r.achievementId);
      if (r.achievementId.startsWith('mod_')) state.passed.push(r.achievementId.slice(4));
    }
  }
  return state;
}

// Grava no banco só o que mudou entre `before` e `after`. O índice único impede XP em dobro mesmo
// com requisições concorrentes: o XP só é somado quando o lançamento é realmente criado.
async function persist(user, moduleId, before, after) {
  const items = [
    ...after.answered
      .filter((k) => !before.answered.includes(k))
      .map((k) => ({ kind: 'answer', questionKey: k, xp: rules.XP_PER_CORRECT })),
    ...after.ach
      .filter((id) => !before.ach.includes(id))
      .map((id) => ({ kind: 'achievement', achievementId: id, xp: rules.ACHIEVEMENTS.find((a) => a.id === id).xp })),
  ];
  let credited = 0;
  for (const it of items) {
    try {
      await Score.create({ user: user._id, module: moduleId || null, ...it });
      credited += it.xp;
    } catch (err) {
      if (err.code !== 11000) throw err;
    }
  }
  if (!credited && !items.length) return { totalXp: user.totalXp, level: rules.levelOf(user.totalXp) };
  const updated = await User.findByIdAndUpdate(user._id, { $inc: { totalXp: credited } }, { new: true });
  const level = rules.levelOf(updated.totalXp);
  if (updated.level !== level) await User.updateOne({ _id: user._id }, { $set: { level } });
  if (credited) {
    await ranking.increment(user._id, credited);
    rankingSocket.emitUpdate();
  }
  return { totalXp: updated.totalXp, level };
}

const pubAch = (a) => ({ id: a.id, name: a.name, desc: a.desc, em: a.em, xp: a.xp });

function notify(userId, result) {
  const tasks = result.newAch
    .filter((a) => !a.id.startsWith('nivel'))
    .map((a) => ({ type: 'badge', title: 'Conquista desbloqueada!', message: `${a.em} ${a.name}${a.xp ? ` (+${a.xp} XP)` : ''}` }));
  if (result.levelUp) {
    const L = rules.LEVELS[result.level - 1];
    tasks.push({ type: 'level', title: 'Você subiu de nível!', message: `${L.em} Nível ${result.level} — ${L.title}` });
  }
  tasks.forEach((t) => notifications.createInApp(userId, t).catch((e) => logger.warn('notificação:', e.message)));
}

async function listModules(user) {
  const state = await loadState(user);
  return rules.MODULES.map((m) => ({
    order: m.order,
    id: m.id,
    icon: m.icon,
    title: m.title,
    questions: rules.QUESTIONS_PER_MODULE,
    answeredCorrect: state.answered.filter((k) => k.startsWith(`${m.id}-`)).length,
    passed: state.passed.includes(m.id),
    locked: !rules.isUnlocked(m.order, state.passed),
  }));
}

async function startSession(user, order) {
  const mod = rules.moduleByOrder(order);
  if (!mod) throw ApiError.notFound('Módulo não encontrado.');
  const state = await loadState(user);
  if (!rules.isUnlocked(order, state.passed)) {
    throw ApiError.forbidden('Seja aprovado (≥ 70%) no módulo anterior para liberar este.', 'MODULE_LOCKED');
  }
  const dbModule = await Module.findOne({ order });
  const challenge = dbModule && (await Challenge.findOne({ module: dbModule._id, type: 'quiz', published: true }).sort({ order: 1 }));
  const questions = challenge ? await Question.find({ challenge: challenge._id, key: { $regex: `^${mod.id}-` } }).lean() : [];
  if (questions.length !== rules.QUESTIONS_PER_MODULE) {
    throw ApiError.badRequest('Banco de questões incompleto. Execute "npm run seed".', undefined, 'QUESTION_BANK_INCOMPLETE');
  }
  const picked = shuffle(questions);
  const session = await QuizSession.create({ user: user._id, moduleOrder: order, questions: picked.map((q) => q._id) });
  return {
    sessionId: session._id,
    module: { order, id: mod.id, title: mod.title },
    total: picked.length,
    // Nunca envia correctIndex/explicação antes da resposta. `i` é o índice original da alternativa.
    questions: picked.map((q) => ({
      id: q._id,
      statement: q.statement,
      options: shuffle(q.options.map((text, i) => ({ i, text }))),
    })),
  };
}

async function loadSession(user, id) {
  const s = await QuizSession.findOne({ _id: id, user: user._id });
  if (!s) throw ApiError.notFound('Sessão não encontrada ou expirada.');
  return s;
}

async function answer(user, sessionId, { questionId, selected }) {
  const session = await loadSession(user, sessionId);
  if (session.finished) throw ApiError.badRequest('Sessão já encerrada.', undefined, 'SESSION_FINISHED');
  if (!session.questions.some((q) => String(q) === String(questionId))) {
    throw ApiError.badRequest('Questão não pertence a esta sessão.', undefined, 'INVALID_QUESTION');
  }
  const question = await Question.findById(questionId).lean();
  if (!question || selected >= question.options.length) throw ApiError.badRequest('Alternativa inválida.', undefined, 'INVALID_OPTION');
  const right = selected === question.correctIndex;

  // Resposta única por questão (atômico): reenvio concorrente não conta duas vezes.
  const updated = await QuizSession.findOneAndUpdate(
    { _id: session._id, finished: false, 'answers.question': { $ne: question._id } },
    {
      $push: { answers: { question: question._id, selected, isCorrect: right } },
      $inc: { hits: right ? 1 : 0 },
      $set: { streak: right ? session.streak + 1 : 0 },
      $max: { bestStreak: right ? session.streak + 1 : 0 },
    },
    { new: true }
  );
  if (!updated) throw ApiError.badRequest('Esta questão já foi respondida.', undefined, 'ALREADY_ANSWERED');

  const before = await loadState(user);
  const result = rules.applyAnswer(before, { qkey: question.key, right, streak: updated.streak });
  const saved = await persist(user, null, before, result.state);
  notify(user._id, result);
  return {
    correct: right,
    correctIndex: question.correctIndex,
    explanation: question.explanation,
    gainedXp: result.gained,
    totalXp: saved.totalXp,
    level: saved.level,
    levelUp: result.levelUp,
    newAchievements: result.newAch.map(pubAch),
  };
}

async function finish(user, sessionId) {
  const session = await loadSession(user, sessionId);
  if (session.finished) throw ApiError.badRequest('Sessão já encerrada.', undefined, 'SESSION_FINISHED');
  if (session.answers.length < session.questions.length) {
    throw ApiError.badRequest('Responda todas as questões antes de finalizar.', undefined, 'SESSION_INCOMPLETE');
  }
  const mod = rules.moduleByOrder(session.moduleOrder);
  const claimed = await QuizSession.findOneAndUpdate({ _id: session._id, finished: false }, { $set: { finished: true } });
  if (!claimed) throw ApiError.badRequest('Sessão já encerrada.', undefined, 'SESSION_FINISHED');

  const before = await loadState(user);
  const result = rules.applyFinish(before, { moduleId: mod.id, hits: session.hits, total: session.questions.length });
  const saved = await persist(user, null, before, result.state);
  notify(user._id, result);
  const next = rules.moduleByOrder(mod.order + 1);
  return {
    hits: session.hits,
    total: session.questions.length,
    percent: result.percent,
    passed: result.passed,
    bestStreak: session.bestStreak,
    gainedXp: result.gained,
    totalXp: saved.totalXp,
    level: saved.level,
    levelUp: result.levelUp,
    newAchievements: result.newAch.map(pubAch),
    nextModuleUnlocked: !!next && rules.isUnlocked(next.order, result.state.passed),
  };
}

async function me(user) {
  const state = await loadState(user);
  const level = rules.levelOf(state.xp);
  const L = rules.LEVELS[level - 1];
  const into = level === rules.LEVELS.length ? rules.XP_PER_LEVEL : state.xp % rules.XP_PER_LEVEL;
  return {
    xp: state.xp,
    level: { n: level, title: L.title, em: L.em, xpIntoLevel: into, levelSize: rules.XP_PER_LEVEL, max: level === rules.LEVELS.length },
    answeredCorrect: state.answered.length,
    totalQuestions: rules.QUESTIONS_PER_MODULE * rules.MODULES.length,
    passed: state.passed,
    achievements: rules.ACHIEVEMENTS.map((a) => ({ ...pubAch(a), unlocked: state.ach.includes(a.id) })),
  };
}

module.exports = { listModules, startSession, answer, finish, me, loadState };
