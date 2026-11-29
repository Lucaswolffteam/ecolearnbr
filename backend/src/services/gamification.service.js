const User = require('../models/user.model');
const Score = require('../models/score.model');
const Badge = require('../models/badge.model');
const { XP } = require('../utils/constants');
const { levelFromXp, dayKey, nextStreak } = require('../utils/gamification');
const ranking = require('./ranking.service');
const notifications = require('./notification.service');
const rankingSocket = require('../sockets/ranking.socket');
const logger = require('../utils/logger');

// Concede o badge de forma atômica (não duplica mesmo com requisições concorrentes).
async function grantBadge(userId, badge) {
  const res = await User.updateOne(
    { _id: userId, 'badges.badge': { $ne: badge._id } },
    { $push: { badges: { badge: badge._id, unlockedAt: new Date() } } }
  );
  return res.modifiedCount === 1;
}

// Verifica badges por XP e por streak. `user` deve ter totalXp, streak e badges atualizados.
async function checkBadges(user) {
  const owned = (user.badges || []).map((b) => b.badge);
  const streak = (user.streak && user.streak.current) || 0;
  const eligible = await Badge.find({
    _id: { $nin: owned },
    $or: [
      { type: 'xp', xpRequired: { $lte: user.totalXp || 0 } },
      { type: 'streak', streakRequired: { $gt: 0, $lte: streak } },
    ],
  });

  const granted = [];
  for (const badge of eligible) {
    if (await grantBadge(user._id, badge)) granted.push(badge);
  }
  granted.forEach((b) =>
    notifications
      .createInApp(user._id, { type: 'badge', title: 'Novo badge!', message: `Você desbloqueou o badge ${b.name}.` })
      .catch((e) => logger.warn('notificação de badge:', e.message))
  );
  return granted;
}

// Lança XP de forma idempotente: o índice único em Score impede pontuar o mesmo item duas vezes.
async function awardXp({ userId, moduleId = null, kind, contentId, challengeId, dayKey: key, xp, note }) {
  try {
    await Score.create({
      user: userId,
      module: moduleId,
      kind,
      content: contentId,
      challenge: challengeId,
      dayKey: key,
      xp,
      note,
    });
  } catch (err) {
    if (err.code === 11000) return { awarded: false, xp: 0, reason: 'ALREADY_COMPLETED' };
    throw err;
  }

  const updated = await User.findByIdAndUpdate(userId, { $inc: { totalXp: xp } }, { new: true });
  const previousLevel = levelFromXp(updated.totalXp - xp);
  const level = levelFromXp(updated.totalXp);
  if (updated.level !== level) {
    await User.updateOne({ _id: userId }, { $set: { level } });
    updated.level = level;
  }

  const newBadges = await checkBadges(updated);
  const levelUp = level > previousLevel;
  if (levelUp) {
    notifications
      .createInApp(userId, { type: 'level', title: 'Você subiu de nível!', message: `Agora você está no nível ${level}.` })
      .catch((e) => logger.warn('notificação de nível:', e.message));
  }

  await ranking.increment(userId, xp);
  rankingSocket.emitUpdate();

  return {
    awarded: true,
    xp,
    totalXp: updated.totalXp,
    level,
    levelUp,
    newBadges: newBadges.map((b) => ({ id: b._id, name: b.name, description: b.description, iconUrl: b.iconUrl })),
  };
}

// Atualiza a sequência de dias consecutivos (streak). O bônus de 10 XP vale a partir do 2º dia seguido.
async function touchStreak(userId) {
  const user = await User.findById(userId).select('streak');
  if (!user) return null;
  const today = dayKey();
  const result = nextStreak({
    lastDayKey: user.streak && user.streak.lastDayKey,
    todayKey: today,
    current: (user.streak && user.streak.current) || 0,
  });
  if (!result.changed) return null;

  await User.updateOne(
    { _id: userId },
    { $set: { 'streak.current': result.streak, 'streak.lastDayKey': today }, $max: { 'streak.longest': result.streak } }
  );

  let bonus = null;
  if (result.bonus) bonus = await awardXp({ userId, kind: 'streak', dayKey: today, xp: XP.STREAK });
  await checkBadges(await User.findById(userId));
  return { streak: result.streak, bonus };
}

module.exports = { checkBadges, awardXp, touchStreak };
