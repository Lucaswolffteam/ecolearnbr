const Module = require('../models/module.model');
const Content = require('../models/content.model');
const Challenge = require('../models/challenge.model');
const Question = require('../models/question.model');
const Answer = require('../models/answer.model');
const Badge = require('../models/badge.model');
const User = require('../models/user.model');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const reports = require('../services/report.service');
const notifications = require('../services/notification.service');

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Fábrica de CRUD para recursos simples. `onDelete` permite remoção em cascata.
function crud(Model, { label, sort = { createdAt: -1 }, filters = [], onDelete } = {}) {
  return {
    list: asyncHandler(async (req, res) => {
      const filter = {};
      filters.forEach((f) => {
        if (typeof req.query[f] === 'string' && /^[0-9a-fA-F]{24}$/.test(req.query[f])) filter[f] = req.query[f];
      });
      const items = await Model.find(filter).sort(sort).lean();
      res.json({ items });
    }),
    get: asyncHandler(async (req, res) => {
      const item = await Model.findById(req.params.id).lean();
      if (!item) throw ApiError.notFound(`${label} não encontrado(a).`);
      res.json({ item });
    }),
    create: asyncHandler(async (req, res) => {
      const item = await Model.create(req.body);
      res.status(201).json({ item });
    }),
    update: asyncHandler(async (req, res) => {
      const item = await Model.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true, runValidators: true });
      if (!item) throw ApiError.notFound(`${label} não encontrado(a).`);
      res.json({ item });
    }),
    remove: asyncHandler(async (req, res) => {
      const item = await Model.findByIdAndDelete(req.params.id);
      if (!item) throw ApiError.notFound(`${label} não encontrado(a).`);
      if (onDelete) await onDelete(item);
      res.status(204).end();
    }),
  };
}

const removeChallengeData = async (challenge) => {
  await Promise.all([
    Question.deleteMany({ challenge: challenge._id }),
    Answer.deleteMany({ challenge: challenge._id }),
    Challenge.updateMany({ prerequisite: challenge._id }, { $set: { prerequisite: null } }),
  ]);
};

exports.modules = crud(Module, {
  label: 'Módulo',
  sort: { order: 1 },
  onDelete: async (mod) => {
    const challenges = await Challenge.find({ module: mod._id }).select('_id');
    await Promise.all([
      Content.deleteMany({ module: mod._id }),
      ...challenges.map((c) => removeChallengeData(c)),
    ]);
    await Challenge.deleteMany({ module: mod._id });
  },
});

exports.contents = crud(Content, { label: 'Conteúdo', sort: { module: 1, order: 1 }, filters: ['module'] });
exports.badges = crud(Badge, { label: 'Badge', sort: { xpRequired: 1 } });

const challengeCrud = crud(Challenge, {
  label: 'Desafio',
  sort: { module: 1, order: 1 },
  filters: ['module'],
  onDelete: removeChallengeData,
});
exports.challenges = {
  ...challengeCrud,
  // Cria o desafio já com as questões (quiz) em uma única chamada.
  create: asyncHandler(async (req, res) => {
    const { questions = [], ...data } = req.body;
    if (data.type === 'mission' && questions.length) {
      throw ApiError.badRequest('Missões não possuem questões.', undefined, 'MISSION_WITH_QUESTIONS');
    }
    const challenge = await Challenge.create(data);
    let created = [];
    try {
      created = await Question.insertMany(questions.map((q) => ({ ...q, challenge: challenge._id })));
    } catch (err) {
      await Challenge.deleteOne({ _id: challenge._id }); // evita desafio órfão
      throw err;
    }
    res.status(201).json({ item: challenge, questions: created });
  }),
  // Admin enxerga as questões COM gabarito.
  get: asyncHandler(async (req, res) => {
    const item = await Challenge.findById(req.params.id).lean();
    if (!item) throw ApiError.notFound('Desafio não encontrado(a).');
    const questions = await Question.find({ challenge: item._id }).lean();
    res.json({ item, questions });
  }),
};

exports.questions = {
  create: asyncHandler(async (req, res) => {
    const challenge = await Challenge.findById(req.params.id);
    if (!challenge) throw ApiError.notFound('Desafio não encontrado.');
    if (challenge.type !== 'quiz') throw ApiError.badRequest('Só quizzes possuem questões.', undefined, 'NOT_A_QUIZ');
    const item = await Question.create({ ...req.body, challenge: challenge._id });
    res.status(201).json({ item });
  }),
  update: asyncHandler(async (req, res) => {
    const question = await Question.findById(req.params.id);
    if (!question) throw ApiError.notFound('Questão não encontrada.');
    question.set(req.body);
    await question.save(); // dispara a validação de correctIndex
    res.json({ item: question });
  }),
  remove: asyncHandler(async (req, res) => {
    const item = await Question.findByIdAndDelete(req.params.id);
    if (!item) throw ApiError.notFound('Questão não encontrada.');
    await Answer.deleteMany({ question: item._id });
    res.status(204).end();
  }),
};

// ---------- usuários ----------
exports.listUsers = asyncHandler(async (req, res) => {
  const { page, limit, search } = req.query;
  const filter = {};
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: rx }, { email: rx }];
  }
  const [items, total] = await Promise.all([
    User.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);
  items.forEach((u) => {
    delete u.passwordHash;
    delete u.refreshTokens;
  });
  res.json({ page, limit, total, items });
});

exports.patchUser = asyncHandler(async (req, res) => {
  if (String(req.user._id) === req.params.id) {
    throw ApiError.badRequest('Você não pode alterar a própria conta por aqui.', undefined, 'SELF_UPDATE');
  }
  const update = { $set: req.body };
  if (req.body.isActive === false) update.$set.refreshTokens = []; // encerra as sessões
  const user = await User.findByIdAndUpdate(req.params.id, update, { new: true });
  if (!user) throw ApiError.notFound('Usuário não encontrado.');
  res.json({ user });
});

// ---------- relatórios e notificações ----------
exports.reportOverview = asyncHandler(async (_req, res) => res.json(await reports.overview()));
exports.reportChallenges = asyncHandler(async (_req, res) => res.json(await reports.challenges()));

exports.remindInactive = asyncHandler(async (req, res) => {
  res.json(await notifications.remindInactive({ days: req.body.days }));
});
