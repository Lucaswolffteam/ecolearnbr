require('dotenv').config();

const bool = (v, d = false) =>
  v === undefined || v === '' ? d : ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase());

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';
const isTest = nodeEnv === 'test';

const sameSite = (process.env.COOKIE_SAMESITE || 'lax').toLowerCase();

const env = {
  nodeEnv,
  isProd,
  isTest,
  port: Number(process.env.PORT) || 3000,
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/ecolearn',
  redisUrl: process.env.REDIS_URL || '',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  corsOrigins: (process.env.CORS_ORIGINS || process.env.FRONTEND_URL || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS) || 12,
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || (isTest ? 'test-access-secret' : undefined),
    refreshSecret: process.env.JWT_REFRESH_SECRET || (isTest ? 'test-refresh-secret' : undefined),
    accessTtlSec: 60 * 60, // 1 hora (TCC, seção 5.2)
    refreshTtlSec: 7 * 24 * 60 * 60, // 7 dias
  },
  cookie: {
    sameSite,
    // SameSite=None exige Secure
    secure: sameSite === 'none' ? true : bool(process.env.COOKIE_SECURE, isProd),
    domain: process.env.COOKIE_DOMAIN || undefined,
  },
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    callbackUrl:
      process.env.GOOGLE_CALLBACK_URL || 'http://localhost:3000/api/v1/auth/google/callback',
  },
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || 'EcoLearn <nao-responda@ecolearn.com.br>',
  },
};

if (!isTest) {
  const missing = [];
  if (!env.jwt.accessSecret) missing.push('JWT_ACCESS_SECRET');
  if (!env.jwt.refreshSecret) missing.push('JWT_REFRESH_SECRET');
  if (missing.length) {
    throw new Error(`Variáveis de ambiente obrigatórias ausentes: ${missing.join(', ')}`);
  }
  if (isProd && (env.jwt.accessSecret.length < 32 || env.jwt.refreshSecret.length < 32)) {
    throw new Error('Em produção, os segredos JWT devem ter pelo menos 32 caracteres.');
  }
}

module.exports = env;
