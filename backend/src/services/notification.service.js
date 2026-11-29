const nodemailer = require('nodemailer');
const env = require('../config/env');
const User = require('../models/user.model');
const Notification = require('../models/notification.model');
const { dayKey } = require('../utils/gamification');
const logger = require('../utils/logger');

let transporter;
function getTransporter() {
  if (transporter) return transporter;
  transporter = env.smtp.host
    ? nodemailer.createTransport({
        host: env.smtp.host,
        port: env.smtp.port,
        secure: env.smtp.port === 465,
        auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
      })
    : nodemailer.createTransport({ jsonTransport: true }); // sem SMTP: apenas simula o envio
  return transporter;
}

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function sendEmail({ to, subject, html }) {
  const info = await getTransporter().sendMail({ from: env.smtp.from, to, subject, html });
  if (!env.smtp.host) logger.info(`[e-mail simulado] para=${to} assunto="${subject}"`);
  return info;
}

function createInApp(userId, { type = 'info', title, message = '' }) {
  return Notification.create({ user: userId, type, title, message });
}

async function sendWelcome(user) {
  const name = escapeHtml(user.name.split(' ')[0]);
  return sendEmail({
    to: user.email,
    subject: 'Bem-vindo(a) à EcoLearn 🌱',
    html: `<p>Olá, ${name}!</p><p>Sua conta foi criada e o badge <b>Eco-Iniciante</b> já é seu. Comece a Jornada do Agente Ambiental e ganhe XP a cada atividade.</p>`,
  });
}

// RF08: lembrete para quem não acessa há `days` dias (uma notificação por janela).
async function remindInactive({ days = 3 } = {}) {
  const cutoffDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const cutoffKey = dayKey(cutoffDate);

  const alreadyReminded = await Notification.distinct('user', {
    type: 'reminder',
    createdAt: { $gte: cutoffDate },
  });

  const users = await User.find({
    isActive: true,
    role: 'user',
    createdAt: { $lte: cutoffDate },
    _id: { $nin: alreadyReminded },
    $or: [{ 'streak.lastDayKey': { $lt: cutoffKey } }, { 'streak.lastDayKey': null }],
  })
    .select('name email')
    .limit(500)
    .lean();

  let sent = 0;
  for (const u of users) {
    try {
      await createInApp(u._id, {
        type: 'reminder',
        title: 'Sentimos sua falta!',
        message: 'Volte à EcoLearn e retome sua sequência de dias para ganhar XP extra.',
      });
      await sendEmail({
        to: u.email,
        subject: 'Sua jornada ambiental está te esperando 🌍',
        html: `<p>Olá, ${escapeHtml(u.name.split(' ')[0])}! Faz ${days} dias ou mais que você não aparece. Volte e continue acumulando XP.</p>`,
      });
      sent += 1;
    } catch (err) {
      logger.warn(`Lembrete falhou para ${u.email}:`, err.message);
    }
  }
  return { candidates: users.length, sent };
}

module.exports = { sendEmail, createInApp, sendWelcome, remindInactive };
