const { z } = require('zod');

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Identificador inválido.');
const idParam = z.object({ id: objectId });

const password = z
  .string()
  .min(8, 'A senha deve ter pelo menos 8 caracteres.')
  .max(128, 'A senha deve ter no máximo 128 caracteres.');

// ---------- Auth / usuário ----------
const register = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email().max(254),
  password,
});

const login = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(128),
});

const updateMe = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  avatarUrl: z.string().trim().url().max(500).startsWith('https://').optional(),
});

// ---------- Jogo ----------
const submitQuiz = z.object({
  answers: z
    .array(z.object({ questionId: objectId, selected: z.number().int().min(0).max(5) }))
    .min(1)
    .max(100),
});

const moduleOrderParam = z.object({ order: z.coerce.number().int().min(1).max(5) });
const quizAnswer = z.object({ questionId: objectId, selected: z.number().int().min(0).max(5) });

const completeMission = z.object({
  evidence: z.string().trim().max(1000).optional(),
});

const rankingQuery = z.object({
  scope: z.enum(['weekly', 'global']).default('weekly'),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

const paging = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

// ---------- Admin ----------
const moduleBody = z.object({
  title: z.string().trim().min(2).max(150),
  description: z.string().trim().max(1000).optional(),
  theme: z.string().trim().min(2).max(80),
  order: z.number().int().min(1),
  icon: z.string().trim().max(10).optional(),
  published: z.boolean().optional(),
});

const contentBody = z.object({
  module: objectId,
  type: z.enum(['article', 'video', 'infographic']),
  title: z.string().trim().min(2).max(200),
  body: z.string().max(50000).optional(),
  mediaUrl: z.string().trim().max(500).optional(),
  order: z.number().int().min(1).optional(),
  xpReward: z.number().int().min(0).max(1000).optional(),
});

const questionBody = z.object({
  statement: z.string().trim().min(3).max(1000),
  options: z.array(z.string().trim().min(1).max(300)).min(2).max(6),
  correctIndex: z.number().int().min(0).max(5),
  points: z.number().min(0).max(100).optional(),
  explanation: z.string().trim().max(1000).optional(),
});

const challengeBody = z.object({
  module: objectId,
  type: z.enum(['quiz', 'mission']),
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(5000).optional(),
  xpReward: z.number().int().min(0).max(1000).optional(),
  difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
  order: z.number().int().min(1).optional(),
  prerequisite: objectId.nullable().optional(),
  published: z.boolean().optional(),
});

const badgeBody = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(500).optional(),
  iconUrl: z.string().trim().max(500).optional(),
  type: z.enum(['xp', 'streak', 'manual']).optional(),
  xpRequired: z.number().int().min(0).optional(),
  streakRequired: z.number().int().min(0).optional(),
});

const userPatch = z.object({
  role: z.enum(['user', 'admin']).optional(),
  isActive: z.boolean().optional(),
});

const adminUsersQuery = paging.extend({ search: z.string().trim().max(100).optional() });
const remindBody = z.object({ days: z.number().int().min(1).max(365).default(3) });

module.exports = {
  objectId,
  idParam,
  register,
  login,
  updateMe,
  submitQuiz,
  moduleOrderParam,
  quizAnswer,
  completeMission,
  rankingQuery,
  paging,
  moduleBody,
  moduleUpdate: moduleBody.partial(),
  contentBody,
  contentUpdate: contentBody.partial(),
  questionBody,
  questionUpdate: questionBody.partial(),
  challengeBody: challengeBody.extend({ questions: z.array(questionBody).max(100).optional() }),
  challengeUpdate: challengeBody.partial(),
  badgeBody,
  badgeUpdate: badgeBody.partial(),
  userPatch,
  adminUsersQuery,
  remindBody,
};
