const bcrypt = require('bcryptjs');
const env = require('../config/env');
const User = require('../models/user.model');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const logger = require('../utils/logger');
const authService = require('../services/auth.service');
const gamification = require('../services/gamification.service');
const notifications = require('../services/notification.service');

// Hash descartável para igualar o tempo de resposta quando o e-mail não existe (evita enumeração).
const DUMMY_HASH = bcrypt.hashSync('dummy-password', 4);

// Tokens só vão no corpo da resposta se pedido (?delivery=body) — útil para testes/mobile.
// Para navegadores, a entrega é via cookies HTTPOnly.
function respond(req, res, status, user, tokens) {
  authService.setAuthCookies(res, tokens);
  const body = { user };
  if (req.query.delivery === 'body') body.tokens = tokens;
  return res.status(status).json(body);
}

exports.register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;
  if (await User.exists({ email })) {
    throw ApiError.conflict('Já existe uma conta com esse e-mail.', 'EMAIL_TAKEN');
  }
  const passwordHash = await bcrypt.hash(password, env.bcryptRounds);
  const user = await User.create({ name, email, passwordHash });
  await gamification.checkBadges(user); // concede Eco-Iniciante (0 XP)

  const tokens = await authService.issueTokens(user);
  notifications.sendWelcome(user).catch((e) => logger.warn('e-mail de boas-vindas:', e.message));

  const fresh = await User.findById(user._id).populate('badges.badge');
  return respond(req, res, 201, fresh, tokens);
});

exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+passwordHash');
  const ok = await bcrypt.compare(password, (user && user.passwordHash) || DUMMY_HASH);
  if (!user || !user.passwordHash || !ok) {
    throw ApiError.unauthorized('E-mail ou senha incorretos.', 'INVALID_CREDENTIALS');
  }
  if (!user.isActive) throw ApiError.forbidden('Conta desativada.', 'ACCOUNT_DISABLED');

  await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } });
  await gamification.touchStreak(user._id); // atualiza a sequência diária (+10 XP a partir do 2º dia seguido)
  const tokens = await authService.issueTokens(user);
  const fresh = await User.findById(user._id).populate('badges.badge');
  return respond(req, res, 200, fresh, tokens);
});

exports.refresh = asyncHandler(async (req, res) => {
  const { user, accessToken, refreshToken } = await authService.rotate(req.cookies && req.cookies.refresh_token);
  authService.setAuthCookies(res, { accessToken, refreshToken });
  const body = { user: await User.findById(user._id).populate('badges.badge') };
  if (req.query.delivery === 'body') body.tokens = { accessToken, refreshToken };
  res.json(body);
});

exports.logout = asyncHandler(async (req, res) => {
  await authService.revoke(req.cookies && req.cookies.refresh_token);
  authService.clearAuthCookies(res);
  res.status(204).end();
});

exports.me = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).populate('badges.badge');
  res.json({ user });
});

// Login Google: o callback emite os cookies e redireciona de volta ao frontend.
exports.googleCallback = asyncHandler(async (req, res) => {
  const user = req.user;
  await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } });
  await gamification.touchStreak(user._id);
  const tokens = await authService.issueTokens(user);
  authService.setAuthCookies(res, tokens);
  res.redirect(`${env.frontendUrl}/`);
});
