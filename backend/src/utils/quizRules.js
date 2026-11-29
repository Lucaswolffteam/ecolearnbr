// Regras do quiz gamificado (idênticas às do front-end `index.html`). Funções PURAS, sem I/O,
// cobertas por testes unitários. O servidor é a fonte da verdade: o cliente nunca informa XP.
const BANK = require('../seeds/quiz-bank');

const XP_PER_CORRECT = 5; // por questão, só na 1ª vez que o usuário acerta
const PASS_PERCENT = 70; // aprovação do módulo (9 de 12)
const XP_PER_LEVEL = 100;
const STREAK_ACHIEVEMENT = 5; // acertos seguidos para "Sequência de 5"
const QUESTIONS_PER_MODULE = 12;

const LEVELS = [
  { n: 1, title: 'Semente', em: '🌱' },
  { n: 2, title: 'Broto', em: '🌿' },
  { n: 3, title: 'Guardião Verde', em: '🛡️' },
  { n: 4, title: 'Protetor da Natureza', em: '🦉' },
  { n: 5, title: 'Mestre Sustentável', em: '🌳' },
  { n: 6, title: 'Lenda Verde', em: '🌎' },
];

// Módulos na ordem de liberação (o 1º é livre; os demais exigem aprovação no anterior).
const MODULES = BANK.map((m, i) => ({ order: i + 1, id: m.id, icon: m.icon, title: m.title, badge: m.badge }));

const ACHIEVEMENTS = [
  { id: 'iniciante', em: '🌱', name: 'Eco-Iniciante', desc: 'Criou a conta.', xp: 0 },
  { id: 'primeiro', em: '🎯', name: 'Primeiro Acerto', desc: 'Acertou a primeira questão.', xp: 10 },
  { id: 'sequencia', em: '🔥', name: 'Sequência de 5', desc: '5 acertos seguidos em um quiz.', xp: 20 },
  ...MODULES.map((m) => ({
    id: `mod_${m.id}`,
    em: m.icon,
    name: m.badge,
    desc: `Concluiu o módulo ${m.title} (≥ 70%).`,
    xp: 30,
  })),
  { id: 'perfeito', em: '💯', name: 'Gabarito Perfeito', desc: '12 de 12 em qualquer módulo.', xp: 20 },
  { id: 'mestre', em: '🏆', name: 'Mestre Sustentável', desc: 'Concluiu os 5 módulos.', xp: 50 },
  ...LEVELS.slice(1).map((l) => ({
    id: `nivel${l.n}`,
    em: l.em,
    name: `Nível ${l.n} — ${l.title}`,
    desc: `Chegou ao nível ${l.n} (${(l.n - 1) * XP_PER_LEVEL} XP).`,
    xp: 0,
  })),
];
const ACH = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));

const MAX_XP = ACHIEVEMENTS.reduce((s, a) => s + a.xp, 0) + XP_PER_CORRECT * QUESTIONS_PER_MODULE * MODULES.length;

const levelOf = (xp) => Math.min(LEVELS.length, Math.floor(Math.max(0, xp) / XP_PER_LEVEL) + 1);
const passes = (hits, total) => total > 0 && hits * 100 >= total * PASS_PERCENT;
const moduleByOrder = (order) => MODULES.find((m) => m.order === order);
// `passed`: ids dos módulos aprovados (ex.: ['clima']).
const isUnlocked = (order, passed) => order === 1 || passed.includes(moduleByOrder(order - 1).id);

const emptyState = () => ({ xp: 0, answered: [], passed: [], ach: ['iniciante'], perfect: [] });

// Concede uma conquista (uma única vez). Devolve o XP ganho.
function grant(state, id, log) {
  if (state.ach.includes(id)) return 0;
  const a = ACH.get(id);
  state.ach.push(id);
  state.xp += a.xp;
  log.push(a);
  return a.xp;
}

// Conquistas de nível: 'nivelN' para todo N <= nível atual (0 XP).
function syncLevelAchievements(state, log) {
  const lv = levelOf(state.xp);
  for (let n = 2; n <= lv; n += 1) grant(state, `nivel${n}`, log);
}

// Aplica uma resposta. `qkey` = chave estável da questão (ex.: "clima-3"); `streak` = acertos seguidos
// DENTRO da sessão, já incluindo esta resposta quando correta. Não altera o objeto original.
function applyAnswer(prev, { qkey, right, streak }) {
  const state = JSON.parse(JSON.stringify(prev));
  const newAch = [];
  const levelBefore = levelOf(state.xp);
  let gained = 0;
  if (right) {
    if (!state.answered.includes(qkey)) {
      state.answered.push(qkey);
      state.xp += XP_PER_CORRECT;
      gained += XP_PER_CORRECT;
    }
    gained += grant(state, 'primeiro', newAch);
    if (streak >= STREAK_ACHIEVEMENT) gained += grant(state, 'sequencia', newAch);
  }
  syncLevelAchievements(state, newAch);
  return { state, gained, newAch, level: levelOf(state.xp), levelUp: levelOf(state.xp) > levelBefore };
}

// Fecha uma sessão de módulo: aprovação, "gabarito perfeito" e "mestre".
function applyFinish(prev, { moduleId, hits, total }) {
  const state = JSON.parse(JSON.stringify(prev));
  const newAch = [];
  const levelBefore = levelOf(state.xp);
  const passed = passes(hits, total);
  let gained = 0;
  if (passed && !state.passed.includes(moduleId)) {
    state.passed.push(moduleId);
    gained += grant(state, `mod_${moduleId}`, newAch);
  }
  if (total > 0 && hits === total) {
    if (!state.perfect.includes(moduleId)) state.perfect.push(moduleId);
    gained += grant(state, 'perfeito', newAch);
  }
  if (MODULES.every((m) => state.passed.includes(m.id))) gained += grant(state, 'mestre', newAch);
  syncLevelAchievements(state, newAch);
  return {
    state,
    gained,
    newAch,
    passed,
    percent: total ? Math.round((hits / total) * 100) : 0,
    level: levelOf(state.xp),
    levelUp: levelOf(state.xp) > levelBefore,
  };
}

module.exports = {
  XP_PER_CORRECT, PASS_PERCENT, XP_PER_LEVEL, STREAK_ACHIEVEMENT, QUESTIONS_PER_MODULE, MAX_XP,
  LEVELS, MODULES, ACHIEVEMENTS, levelOf, passes, moduleByOrder, isUnlocked, emptyState, applyAnswer, applyFinish,
};
