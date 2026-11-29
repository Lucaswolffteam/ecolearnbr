const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const env = require('../config/env');
const User = require('../models/user.model');
const ApiError = require('../utils/ApiError');

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

// Emite o par de tokens (acesso 1h + refresh 7d). Só o hash do refresh é guardado no banco.
async function issueTokens(user, { replaceHash } = {}) {
  const sub = String(user._id);
  const accessToken = jwt.sign({ role: user.role }, env.jwt.accessSecret, {
    subject: sub,
    expiresIn: env.jwt.accessTtlSec,
  });
  const refreshToken = jwt.sign({ jti: crypto.randomUUID() }, env.jwt.refreshSecret, {
    subject: sub,
    expiresIn: env.jwt.refreshTtlSec,
  });

  if (replaceHash) {
    await User.updateOne({ _id: user._id }, { $pull: { refreshTokens: { hash: replaceHash } } });
  }
  await User.updateOne(
    { _id: user._id },
    {
      $push: {
        refreshTokens: {
          $each: [{ hash: sha256(refreshToken), expiresAt: new Date(Date.now() + env.jwt.refreshTtlSec * 1000) }],
          $slice: -5, // no máximo 5 sessões ativas por usuário
        },
      },
    }
  );
  return { accessToken, refreshToken };
}

// Rotação: valida o refresh token, invalida-o e emite um novo par.
async function rotate(refreshToken) {
  const invalid = () => ApiError.unauthorized('Sessão expirada. Faça login novamente.', 'REFRESH_INVALID');
  if (!refreshToken) throw invalid();

  let payload;
  try {
    payload = jwt.verify(refreshToken, env.jwt.refreshSecret);
  } catch {
    throw invalid();
  }
  if (!mongoose.isValidObjectId(payload.sub)) throw invalid();

  const hash = sha256(refreshToken);
  const user = await User.findOne({ _id: payload.sub, 'refreshTokens.hash': hash }).select('+refreshTokens');
  if (!user || !user.isActive) throw invalid();

  const tokens = await issueTokens(user, { replaceHash: hash });
  return { user, ...tokens };
}

async function revoke(refreshToken) {
  if (!refreshToken) return;
  const hash = sha256(refreshToken);
  await User.updateOne({ 'refreshTokens.hash': hash }, { $pull: { refreshTokens: { hash } } });
}

function cookieBase() {
  return {
    httpOnly: true,
    secure: env.cookie.secure,
    sameSite: env.cookie.sameSite,
    domain: env.cookie.domain,
  };
}

function setAuthCookies(res, { accessToken, refreshToken }) {
  res.cookie('access_token', accessToken, { ...cookieBase(), maxAge: env.jwt.accessTtlSec * 1000, path: '/' });
  // O refresh token só trafega nas rotas de autenticação.
  res.cookie('refresh_token', refreshToken, {
    ...cookieBase(),
    maxAge: env.jwt.refreshTtlSec * 1000,
    path: '/api/v1/auth',
  });
}

function clearAuthCookies(res) {
  res.clearCookie('access_token', { ...cookieBase(), path: '/' });
  res.clearCookie('refresh_token', { ...cookieBase(), path: '/api/v1/auth' });
}

module.exports = { issueTokens, rotate, revoke, setAuthCookies, clearAuthCookies };
