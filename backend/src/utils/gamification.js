// Funções puras (sem I/O) das regras de gamificação — cobertas por testes unitários.
const { XP, LEVEL_XP, QUIZ_PASS_PERCENT, TIMEZONE } = require('./constants');

const levelFromXp = (xp) => Math.floor(Math.max(0, xp) / LEVEL_XP) + 1;
const xpIntoLevel = (xp) => Math.max(0, xp) % LEVEL_XP;

// Chave de dia (YYYY-MM-DD) no fuso de Brasília.
function dayKey(date = new Date(), tz = TIMEZONE) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function addDays(key, n) {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Segunda-feira da semana a que o dia pertence (usada como chave do ranking semanal).
function weekStartKey(key) {
  const d = new Date(`${key}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7; // segunda = 0
  return addDays(key, -dow);
}

// Calcula a nova sequência de dias consecutivos. O bônus de XP só vale a partir do 2º dia seguido.
function nextStreak({ lastDayKey, todayKey, current = 0 }) {
  if (!lastDayKey) return { streak: 1, changed: true, bonus: false };
  if (lastDayKey === todayKey) return { streak: current, changed: false, bonus: false };
  if (addDays(lastDayKey, 1) === todayKey) {
    return { streak: current + 1, changed: true, bonus: true };
  }
  return { streak: 1, changed: true, bonus: false };
}

function xpForContent(type) {
  switch (type) {
    case 'video':
      return XP.VIDEO;
    case 'infographic':
      return XP.INFOGRAPHIC;
    default:
      return XP.ARTICLE;
  }
}

// Corrige um quiz. `questions`: [{_id, correctIndex, points?, explanation?}];
// `answers`: [{questionId, selected}]. Questões sem resposta contam como erradas.
function gradeQuiz(questions, answers) {
  const selectedBy = new Map(answers.map((a) => [String(a.questionId), a.selected]));
  let earned = 0;
  let possible = 0;
  let correct = 0;

  const details = questions.map((q) => {
    const selected = selectedBy.has(String(q._id)) ? selectedBy.get(String(q._id)) : null;
    const isCorrect = selected === q.correctIndex;
    const points = q.points || 1;
    possible += points;
    if (isCorrect) {
      earned += points;
      correct += 1;
    }
    return {
      questionId: q._id,
      selected,
      correctIndex: q.correctIndex,
      isCorrect,
      explanation: q.explanation || '',
    };
  });

  const percent = possible ? Math.round((earned / possible) * 1000) / 10 : 0;
  // Comparação em inteiros para evitar erros de ponto flutuante (ex.: 7/10).
  const passed = possible > 0 && earned * 100 >= possible * QUIZ_PASS_PERCENT;
  return { correct, total: questions.length, percent, passed, details };
}

module.exports = {
  levelFromXp,
  xpIntoLevel,
  dayKey,
  addDays,
  weekStartKey,
  nextStreak,
  xpForContent,
  gradeQuiz,
};
