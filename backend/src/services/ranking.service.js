const User = require('../models/user.model');
const Score = require('../models/score.model');
const { getRedis } = require('../config/redis');
const { dayKey, weekStartKey } = require('../utils/gamification');
const { TZ_OFFSET } = require('../utils/constants');
const logger = require('../utils/logger');

const GLOBAL_KEY = 'ranking:global';
const WEEK_PREFIX = 'ranking:week:';

const currentWeekKey = () => weekStartKey(dayKey());
const weekRedisKey = (wk = currentWeekKey()) => `${WEEK_PREFIX}${wk}`;
const weekStartDate = () => new Date(`${currentWeekKey()}T00:00:00${TZ_OFFSET}`);

// ---------- escrita ----------
// MongoDB é a fonte da verdade; o Redis é um índice rápido (sorted sets) para leitura.
async function increment(userId, xp) {
  const r = getRedis();
  if (!r || !xp) return;
  try {
    const wk = weekRedisKey();
    await r
      .pipeline()
      .zincrby(GLOBAL_KEY, xp, String(userId))
      .zincrby(wk, xp, String(userId))
      .expire(wk, 60 * 60 * 24 * 21)
      .exec();
  } catch (err) {
    logger.warn('ranking.increment falhou (Redis):', err.message);
  }
}

// Reconstrói os sorted sets a partir do MongoDB (executado na inicialização da API).
async function rebuild() {
  const r = getRedis();
  if (!r) return;
  const locked = await r.set('ranking:rebuild:lock', '1', 'EX', 60, 'NX');
  if (!locked) return; // outra instância já está reconstruindo

  const users = await User.find({ totalXp: { $gt: 0 } }).select('totalXp').lean();
  const weekly = await Score.aggregate([
    { $match: { createdAt: { $gte: weekStartDate() } } },
    { $group: { _id: '$user', xp: { $sum: '$xp' } } },
  ]);

  const load = async (key, rows) => {
    await r.del(key);
    for (let i = 0; i < rows.length; i += 500) {
      const args = [];
      rows.slice(i, i + 500).forEach(([id, xp]) => args.push(xp, String(id)));
      if (args.length) await r.zadd(key, ...args);
    }
  };
  await load(GLOBAL_KEY, users.map((u) => [u._id, u.totalXp]));
  await load(weekRedisKey(), weekly.map((w) => [w._id, w.xp]));
  logger.info(`Ranking reconstruído no Redis (${users.length} usuários).`);
}

// ---------- leitura ----------
async function topRedis(r, scope, limit) {
  const key = scope === 'global' ? GLOBAL_KEY : weekRedisKey();
  const raw = await r.zrevrange(key, 0, limit - 1, 'WITHSCORES');
  const rows = [];
  for (let i = 0; i < raw.length; i += 2) rows.push({ userId: raw[i], xp: Number(raw[i + 1]) });
  return rows;
}

async function topMongo(scope, limit) {
  if (scope === 'global') {
    const users = await User.find({ isActive: true, totalXp: { $gt: 0 } })
      .sort({ totalXp: -1, _id: 1 })
      .limit(limit)
      .select('totalXp')
      .lean();
    return users.map((u) => ({ userId: String(u._id), xp: u.totalXp }));
  }
  const rows = await Score.aggregate([
    { $match: { createdAt: { $gte: weekStartDate() } } },
    { $group: { _id: '$user', xp: { $sum: '$xp' } } },
    { $sort: { xp: -1, _id: 1 } },
    { $limit: limit },
  ]);
  return rows.map((r) => ({ userId: String(r._id), xp: r.xp }));
}

async function hydrate(rows) {
  const users = await User.find({ _id: { $in: rows.map((r) => r.userId) }, isActive: true })
    .select('name avatarUrl level')
    .lean();
  const byId = new Map(users.map((u) => [String(u._id), u]));
  const out = [];
  rows.forEach((row) => {
    const u = byId.get(String(row.userId));
    if (!u) return; // usuário removido/desativado
    out.push({
      position: out.length + 1,
      userId: u._id,
      name: u.name,
      avatarUrl: u.avatarUrl,
      level: u.level,
      xp: row.xp,
    });
  });
  return out;
}

async function top({ scope = 'weekly', limit = 10 } = {}) {
  let rows = null;
  const r = getRedis();
  if (r) {
    try {
      rows = await topRedis(r, scope, limit);
    } catch (err) {
      logger.warn('ranking.top via Redis falhou, usando MongoDB:', err.message);
    }
  }
  if (!rows) rows = await topMongo(scope, limit);
  return hydrate(rows);
}

async function userRankMongo(user, scope) {
  if (scope === 'global') {
    const xp = user.totalXp;
    if (!xp) return { rank: null, xp: 0 };
    const higher = await User.countDocuments({ isActive: true, totalXp: { $gt: xp } });
    return { rank: higher + 1, xp };
  }
  const match = { $match: { createdAt: { $gte: weekStartDate() } } };
  const mine = await Score.aggregate([
    match,
    { $match: { user: user._id } },
    { $group: { _id: null, xp: { $sum: '$xp' } } },
  ]);
  const xp = mine[0] ? mine[0].xp : 0;
  if (!xp) return { rank: null, xp: 0 };
  const higher = await Score.aggregate([
    match,
    { $group: { _id: '$user', xp: { $sum: '$xp' } } },
    { $match: { xp: { $gt: xp } } },
    { $count: 'n' },
  ]);
  return { rank: (higher[0] ? higher[0].n : 0) + 1, xp };
}

async function userRank(user) {
  const r = getRedis();
  if (r) {
    try {
      const out = {};
      for (const [scope, key] of [['global', GLOBAL_KEY], ['weekly', weekRedisKey()]]) {
        const [rank, xp] = await Promise.all([r.zrevrank(key, String(user._id)), r.zscore(key, String(user._id))]);
        out[scope] = { rank: rank === null ? null : rank + 1, xp: xp === null ? 0 : Number(xp) };
      }
      return out;
    } catch (err) {
      logger.warn('ranking.userRank via Redis falhou, usando MongoDB:', err.message);
    }
  }
  const [global, weekly] = await Promise.all([userRankMongo(user, 'global'), userRankMongo(user, 'weekly')]);
  return { global, weekly };
}

module.exports = { increment, rebuild, top, userRank, currentWeekKey };
