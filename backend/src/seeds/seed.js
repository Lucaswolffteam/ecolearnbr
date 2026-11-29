/* Seed idempotente: badges, os 5 módulos do TCC (Quadro 3), conteúdos, desafios e administrador.
 * Uso: npm run seed
 *
 * ATENÇÃO: os artigos/vídeos/infográficos são MARCADORES DE POSIÇÃO com a quantidade definida no TCC.
 * Os textos e mídias definitivos devem ser cadastrados pelo painel administrativo.
 * Os 5 quizzes (60 questões) vêm completos do banco quiz-bank.js, idêntico ao do site.
 */
const bcrypt = require('bcryptjs');
const env = require('../config/env');
require('../models');
const { Module, Content, Challenge, Question, Badge, User } = require('../models');
const { connectDb, disconnectDb } = require('../config/db');
const logger = require('../utils/logger');
const BANK = require('./quiz-bank');
const { ACHIEVEMENTS } = require('../utils/quizRules');

// As 15 conquistas do quiz (mesmas do site) + a Chama Verde (streak de 7 dias). Concedidas pelo quiz.service.
const BADGES = [
  ...ACHIEVEMENTS.map((a) => ({ name: a.name, description: a.desc, iconUrl: a.em, type: 'manual', xpRequired: a.xp })),
  { name: 'Chama Verde', description: 'Acessou a plataforma por 7 dias seguidos.', type: 'streak', streakRequired: 7 },
];

// Estrutura dos módulos conforme o Quadro 3 do TCC.
const MODULES = [
  { order: 1, title: 'Mudanças Climáticas', theme: 'clima', icon: '🌡️', articles: 4, videos: 3, infographics: 2, quizzes: 2, missions: 1 },
  { order: 2, title: 'Biodiversidade e Ecossistemas', theme: 'biodiversidade', icon: '🦋', articles: 5, videos: 4, infographics: 3, quizzes: 3, missions: 1 },
  { order: 3, title: 'Gestão de Resíduos Sólidos', theme: 'residuos', icon: '♻️', articles: 4, videos: 3, infographics: 2, quizzes: 2, missions: 2 },
  { order: 4, title: 'Recursos Hídricos', theme: 'agua', icon: '💧', articles: 4, videos: 3, infographics: 2, quizzes: 2, missions: 1 },
  { order: 5, title: 'Consumo Sustentável', theme: 'consumo', icon: '🛍️', articles: 5, videos: 4, infographics: 3, quizzes: 3, missions: 2 },
];

const PLACEHOLDER = 'Conteúdo de exemplo — substitua pelo material definitivo no painel administrativo.';


async function upsertChallenge(moduleId, title, data) {
  return Challenge.findOneAndUpdate(
    { module: moduleId, title },
    { $setOnInsert: { module: moduleId, title, ...data } },
    { upsert: true, new: true }
  );
}

async function main() {
  await connectDb();

  for (const b of BADGES) {
    await Badge.updateOne({ name: b.name }, { $setOnInsert: b }, { upsert: true });
  }

  for (const m of MODULES) {
    const mod = await Module.findOneAndUpdate(
      { order: m.order },
      { $setOnInsert: { order: m.order, title: m.title, theme: m.theme, icon: m.icon, description: `Módulo ${m.order}: ${m.title}.` } },
      { upsert: true, new: true }
    );

    const plan = [
      ['article', m.articles, 'Artigo'],
      ['video', m.videos, 'Vídeo'],
      ['infographic', m.infographics, 'Infográfico'],
    ];
    let order = 1;
    for (const [type, qty, label] of plan) {
      for (let i = 1; i <= qty; i += 1) {
        const title = `${label} ${i} — ${m.title}`;
        await Content.updateOne(
          { module: mod._id, title },
          { $setOnInsert: { module: mod._id, type, title, order, body: type === 'article' ? PLACEHOLDER : '' } },
          { upsert: true }
        );
        order += 1;
      }
    }

    // Quiz do módulo: 12 questões do banco (src/seeds/quiz-bank.js), com chave estável "<módulo>-<n>".
    const bank = BANK[m.order - 1];
    const quiz = await upsertChallenge(mod._id, `Quiz do módulo: ${m.title}`, { type: 'quiz', order: 1, xpReward: 0, published: true });
    for (let i = 0; i < bank.q.length; i += 1) {
      const [statement, options, correctIndex, explanation] = bank.q[i];
      await Question.updateOne(
        { key: `${bank.id}-${i}` },
        { $set: { challenge: quiz._id, key: `${bank.id}-${i}`, statement, options, correctIndex, explanation } },
        { upsert: true }
      );
    }
    for (let i = 1; i <= m.missions; i += 1) {
      await upsertChallenge(mod._id, `Missão ${i}: ${m.title}`, { type: 'mission', order: 1 + i, published: false, description: 'Aguardando definição da atividade prática pelo painel administrativo.' });
    }
  }

  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    const email = process.env.ADMIN_EMAIL.toLowerCase();
    const exists = await User.exists({ email });
    if (!exists) {
      await User.create({
        name: 'Administrador',
        email,
        role: 'admin',
        passwordHash: await bcrypt.hash(process.env.ADMIN_PASSWORD, env.bcryptRounds),
      });
      logger.info(`Administrador criado: ${email}`);
    } else {
      logger.info('Administrador já existe — nenhuma alteração feita.');
    }
  }

  logger.info('Seed concluído.');
  await disconnectDb();
}

main().catch(async (err) => {
  logger.error('Seed falhou:', err);
  await disconnectDb();
  process.exit(1);
});
