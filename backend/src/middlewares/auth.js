const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/user.model');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

function extractToken(req) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) return { token: header.slice(7), via: 'bearer' };
  if (req.cookies && req.cookies.access_token) return { token: req.cookies.access_token, via: 'cookie' };
  return null;
}

async function loadUser(req) {
  const found = extractToken(req);
  if (!found) return null;
  let payload;
  try {
    payload = jwt.verify(found.token, env.jwt.accessSecret);
  } catch {
    throw ApiError.unauthorized('Sessão inválida ou expirada.', 'TOKEN_INVALID');
  }
  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) throw ApiError.unauthorized('Conta inexistente ou desativada.', 'TOKEN_INVALID');
  req.user = user;
  req.authVia = found.via;
  return user;
}

const authenticate = asyncHandler(async (req, _res, next) => {
  const user = await loadUser(req);
  if (!user) throw ApiError.unauthorized('Autenticação necessária.');
  next();
});

// Carrega o usuário se houver token válido; caso contrário segue como visitante.
const optionalAuth = asyncHandler(async (req, _res, next) => {
  try {
    await loadUser(req);
  } catch {
    /* visitante */
  }
  next();
});

const authorize = (...roles) => (req, _res, next) =>
  roles.includes(req.user && req.user.role) ? next() : next(ApiError.forbidden());

module.exports = { authenticate, optionalAuth, authorize };
