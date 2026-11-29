process.env.NODE_ENV = 'test';
const { expect } = require('chai');
const {
  levelFromXp,
  xpIntoLevel,
  dayKey,
  addDays,
  weekStartKey,
  nextStreak,
  xpForContent,
  gradeQuiz,
} = require('../src/utils/gamification');

describe('Regras de gamificação (funções puras)', () => {
  describe('níveis', () => {
    it('sobe de nível a cada 100 XP', () => {
      expect(levelFromXp(0)).to.equal(1);
      expect(levelFromXp(99)).to.equal(1);
      expect(levelFromXp(100)).to.equal(2);
      expect(levelFromXp(1240)).to.equal(13);
    });
    it('calcula o XP dentro do nível atual', () => {
      expect(xpIntoLevel(0)).to.equal(0);
      expect(xpIntoLevel(130)).to.equal(30);
      expect(xpIntoLevel(1240)).to.equal(40);
    });
  });

  describe('XP por conteúdo', () => {
    it('artigo e infográfico = 10 XP; vídeo = 15 XP', () => {
      expect(xpForContent('article')).to.equal(10);
      expect(xpForContent('infographic')).to.equal(10);
      expect(xpForContent('video')).to.equal(15);
    });
  });

  describe('datas (fuso de Brasília)', () => {
    it('usa o dia de Brasília, não o UTC', () => {
      // 01:30 UTC de 2026-03-02 ainda é 22:30 de 2026-03-01 em Brasília (UTC-3)
      expect(dayKey(new Date('2026-03-02T01:30:00Z'))).to.equal('2026-03-01');
      expect(dayKey(new Date('2026-03-02T03:00:00Z'))).to.equal('2026-03-02');
    });
    it('soma dias atravessando mês e ano', () => {
      expect(addDays('2026-02-28', 1)).to.equal('2026-03-01');
      expect(addDays('2026-12-31', 1)).to.equal('2027-01-01');
      expect(addDays('2026-03-01', -1)).to.equal('2026-02-28');
    });
    it('a semana começa na segunda-feira', () => {
      expect(weekStartKey('2026-11-23')).to.equal('2026-11-23'); // segunda
      expect(weekStartKey('2026-11-28')).to.equal('2026-11-23'); // sábado
      expect(weekStartKey('2026-11-29')).to.equal('2026-11-23'); // domingo
      expect(weekStartKey('2026-11-30')).to.equal('2026-11-30'); // próxima segunda
    });
  });

  describe('streak', () => {
    it('primeiro acesso inicia a sequência sem bônus', () => {
      expect(nextStreak({ lastDayKey: null, todayKey: '2026-11-28', current: 0 })).to.deep.equal({
        streak: 1, changed: true, bonus: false,
      });
    });
    it('mesmo dia não altera nada', () => {
      const r = nextStreak({ lastDayKey: '2026-11-28', todayKey: '2026-11-28', current: 4 });
      expect(r).to.deep.equal({ streak: 4, changed: false, bonus: false });
    });
    it('dia seguinte incrementa e concede bônus', () => {
      const r = nextStreak({ lastDayKey: '2026-11-27', todayKey: '2026-11-28', current: 4 });
      expect(r).to.deep.equal({ streak: 5, changed: true, bonus: true });
    });
    it('pular um dia reinicia a sequência', () => {
      const r = nextStreak({ lastDayKey: '2026-11-25', todayKey: '2026-11-28', current: 9 });
      expect(r).to.deep.equal({ streak: 1, changed: true, bonus: false });
    });
    it('funciona na virada de mês', () => {
      const r = nextStreak({ lastDayKey: '2026-11-30', todayKey: '2026-12-01', current: 2 });
      expect(r.streak).to.equal(3);
      expect(r.bonus).to.equal(true);
    });
  });

  describe('correção de quiz', () => {
    const mk = (n, correctIndex = 0) => Array.from({ length: n }, (_, i) => ({ _id: `q${i}`, correctIndex }));

    it('aprova com 70% ou mais (7 de 10)', () => {
      const qs = mk(10);
      const answers = qs.map((q, i) => ({ questionId: q._id, selected: i < 7 ? 0 : 1 }));
      const r = gradeQuiz(qs, answers);
      expect(r.correct).to.equal(7);
      expect(r.percent).to.equal(70);
      expect(r.passed).to.equal(true);
    });
    it('reprova abaixo de 70% (6 de 10)', () => {
      const qs = mk(10);
      const answers = qs.map((q, i) => ({ questionId: q._id, selected: i < 6 ? 0 : 1 }));
      expect(gradeQuiz(qs, answers).passed).to.equal(false);
    });
    it('3 de 4 (75%) aprova; 2 de 4 (50%) reprova', () => {
      const qs = mk(4);
      const three = qs.map((q, i) => ({ questionId: q._id, selected: i < 3 ? 0 : 1 }));
      const two = qs.map((q, i) => ({ questionId: q._id, selected: i < 2 ? 0 : 1 }));
      expect(gradeQuiz(qs, three).passed).to.equal(true);
      expect(gradeQuiz(qs, two).passed).to.equal(false);
    });
    it('questão sem resposta conta como errada', () => {
      const qs = mk(2);
      const r = gradeQuiz(qs, [{ questionId: 'q0', selected: 0 }]);
      expect(r.correct).to.equal(1);
      expect(r.details[1].selected).to.equal(null);
      expect(r.passed).to.equal(false);
    });
    it('respeita a pontuação (points) de cada questão', () => {
      const qs = [
        { _id: 'a', correctIndex: 0, points: 3 },
        { _id: 'b', correctIndex: 0, points: 1 },
      ];
      // acertou só a de 3 pontos: 3/4 = 75% => aprovado
      const r = gradeQuiz(qs, [{ questionId: 'a', selected: 0 }, { questionId: 'b', selected: 1 }]);
      expect(r.percent).to.equal(75);
      expect(r.passed).to.equal(true);
    });
    it('quiz sem questões nunca aprova', () => {
      expect(gradeQuiz([], []).passed).to.equal(false);
    });
    it('devolve o gabarito e a explicação em cada item', () => {
      const qs = [{ _id: 'x', correctIndex: 2, explanation: 'porque sim' }];
      const r = gradeQuiz(qs, [{ questionId: 'x', selected: 1 }]);
      expect(r.details[0]).to.include({ correctIndex: 2, isCorrect: false, explanation: 'porque sim' });
    });
  });
});
