const Challenge = require('../models/challenge.model');
const Question = require('../models/question.model');
const Answer = require('../models/answer.model');
const Score = require('../models/score.model');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const progress = require('../services/progress.service');
const gamification = require('../services/gamification.service');
const { gradeQuiz } = require('../utils/gamification');

async function loadAccessible(req) {
  const challenge = await Challenge.findOne({ _id: req.params.id, published: true });
  if (!challenge) throw ApiError.notFound('Desafio não encontrado.');
  await progress.assertModuleUnlocked(req.user, challenge.module);
  if (challenge.prerequisite) {
    const done = await Score.exists({ user: req.user._id, challenge: challenge.prerequisite });
    if (!done) throw ApiError.forbidden('Conclua o desafio anterior primeiro.', 'CHALLENGE_LOCKED');
  }
  return challenge;
}

// Nunca envia o gabarito (correctIndex/explanation) antes da resposta.
exports.get = asyncHandler(async (req, res) => {
  const challenge = await loadAccessible(req);
  const [questions, done, attempts] = await Promise.all([
    Question.find({ challenge: challenge._id }).select('-correctIndex -explanation').lean(),
    Score.exists({ user: req.user._id, challenge: challenge._id }),
    Answer.distinct('attempt', { user: req.user._id, challenge: challenge._id }),
  ]);
  res.json({ challenge, questions, completed: !!done, attempts: attempts.length });
});

// Envia as respostas do quiz. A correção é feita no servidor; o XP só é concedido na 1ª aprovação (>= 70%).
exports.submit = asyncHandler(async (req, res) => {
  const challenge = await loadAccessible(req);
  if (challenge.type !== 'quiz') throw ApiError.badRequest('Este desafio não é um quiz.', undefined, 'NOT_A_QUIZ');

  const questions = await Question.find({ challenge: challenge._id }).lean();
  if (!questions.length) throw ApiError.badRequest('Quiz sem questões.', undefined, 'EMPTY_QUIZ');

  const validIds = new Set(questions.map((q) => String(q._id)));
  if (req.body.answers.some((a) => !validIds.has(a.questionId))) {
    throw ApiError.badRequest('Resposta para questão que não pertence ao quiz.', undefined, 'INVALID_QUESTION');
  }

  const result = gradeQuiz(questions, req.body.answers);

  const previous = await Answer.distinct('attempt', { user: req.user._id, challenge: challenge._id });
  const attempt = previous.length + 1;
  await Answer.insertMany(
    result.details.map((d) => ({
      user: req.user._id,
      challenge: challenge._id,
      question: d.questionId,
      attempt,
      selected: d.selected,
      isCorrect: d.isCorrect,
    }))
  );

  let reward = { awarded: false, xp: 0, reason: 'BELOW_THRESHOLD' };
  if (result.passed) {
    reward = await gamification.awardXp({
      userId: req.user._id,
      moduleId: challenge.module,
      kind: 'quiz',
      challengeId: challenge._id,
      xp: challenge.xpReward,
    });
  }
  const streak = await gamification.touchStreak(req.user._id);

  res.json({
    attempt,
    score: { correct: result.correct, total: result.total, percent: result.percent, passed: result.passed },
    feedback: result.details, // feedback imediato (RF03): gabarito revelado após responder
    reward,
    streak,
  });
});

// Conclui uma missão prática (50 XP, uma única vez).
exports.complete = asyncHandler(async (req, res) => {
  const challenge = await loadAccessible(req);
  if (challenge.type !== 'mission') {
    throw ApiError.badRequest('Este desafio não é uma missão.', undefined, 'NOT_A_MISSION');
  }
  const reward = await gamification.awardXp({
    userId: req.user._id,
    moduleId: challenge.module,
    kind: 'mission',
    challengeId: challenge._id,
    xp: challenge.xpReward,
    note: req.body.evidence,
  });
  const streak = await gamification.touchStreak(req.user._id);
  res.json({ reward, streak });
});
