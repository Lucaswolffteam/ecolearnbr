const rateLimit = require('express-rate-limit');
const env = require('../config/env');

const make = (windowMs, limit, message) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => env.isTest,
    message: { error: { code: 'RATE_LIMITED', message } },
  });

// Limite geral por IP (o TCC prevê até 500 usuários simultâneos).
const globalLimiter = make(15 * 60 * 1000, 1000, 'Muitas requisições. Tente novamente em instantes.');

// Limite mais rígido para login/cadastro (mitiga força bruta).
const authLimiter = make(15 * 60 * 1000, 30, 'Muitas tentativas de autenticação. Aguarde alguns minutos.');

module.exports = { globalLimiter, authLimiter };
