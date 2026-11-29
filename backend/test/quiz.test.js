// Regras do quiz (puras) e rotas /quiz sem banco. Espelham as regras do site (index.html).
process.env.NODE_ENV = 'test';
const { expect } = require('chai');
const http = require('http');
const R = require('../src/utils/quizRules');
const BANK = require('../src/seeds/quiz-bank');
const app = require('../src/app');

describe('Banco de questões', () => {
  it('tem 5 módulos x 12 questões = 60', () => {
    expect(BANK).to.have.length(5);
    BANK.forEach((m) => expect(m.q).to.have.length(12));
  });
  it('cada questão tem alternativas, gabarito válido e explicação', () => {
    BANK.forEach((m) =>
      m.q.forEach(([stmt, opts, ok, expl]) => {
        expect(stmt).to.be.a('string').and.not.empty;
        expect(opts.length).to.be.within(2, 6);
        expect(ok).to.be.within(0, opts.length - 1);
        expect(expl).to.be.a('string').and.not.empty;
      })
    );
  });
});

describe('Regras do quiz (puras)', () => {
  it('15 conquistas, 6 níveis e XP máximo de 550', () => {
    expect(R.ACHIEVEMENTS).to.have.length(15);
    expect(R.LEVELS).to.have.length(6);
    expect(R.MAX_XP).to.equal(550);
  });
  it('nível = floor(xp/100)+1, limitado a 6', () => {
    expect(R.levelOf(0)).to.equal(1);
    expect(R.levelOf(99)).to.equal(1);
    expect(R.levelOf(100)).to.equal(2);
    expect(R.levelOf(500)).to.equal(6);
    expect(R.levelOf(5000)).to.equal(6);
  });
  it('aprovação: 9 de 12 (75%) passa; 8 de 12 (66,7%) não', () => {
    expect(R.passes(9, 12)).to.equal(true);
    expect(R.passes(8, 12)).to.equal(false);
    expect(R.passes(0, 0)).to.equal(false);
  });
  it('módulos liberam em sequência', () => {
    expect(R.isUnlocked(1, [])).to.equal(true);
    expect(R.isUnlocked(2, [])).to.equal(false);
    expect(R.isUnlocked(2, ['clima'])).to.equal(true);
    expect(R.isUnlocked(3, ['clima'])).to.equal(false);
  });
  it('1º acerto: +5 XP da questão e +10 da conquista "Primeiro Acerto"', () => {
    const r = R.applyAnswer(R.emptyState(), { qkey: 'clima-0', right: true, streak: 1 });
    expect(r.gained).to.equal(15);
    expect(r.state.xp).to.equal(15);
    expect(r.state.ach).to.include('primeiro');
  });
  it('acertar a mesma questão de novo não rende XP', () => {
    const a = R.applyAnswer(R.emptyState(), { qkey: 'clima-0', right: true, streak: 1 });
    const b = R.applyAnswer(a.state, { qkey: 'clima-0', right: true, streak: 1 });
    expect(b.gained).to.equal(0);
    expect(b.state.xp).to.equal(a.state.xp);
  });
  it('errar não rende XP nem conquista', () => {
    const r = R.applyAnswer(R.emptyState(), { qkey: 'clima-0', right: false, streak: 0 });
    expect(r.gained).to.equal(0);
    expect(r.state.ach).to.deep.equal(['iniciante']);
  });
  it('5 acertos seguidos concedem "Sequência de 5" (+20 XP)', () => {
    const r = R.applyAnswer(R.emptyState(), { qkey: 'clima-4', right: true, streak: 5 });
    expect(r.state.ach).to.include('sequencia');
    expect(r.gained).to.equal(5 + 10 + 20);
  });
  it('subir de nível concede a conquista de nível (0 XP)', () => {
    const s = R.emptyState();
    s.xp = 95;
    const r = R.applyAnswer(s, { qkey: 'clima-1', right: true, streak: 1 });
    expect(r.levelUp).to.equal(true);
    expect(r.level).to.equal(2);
    expect(r.state.ach).to.include('nivel2');
  });
  it('aprovar o módulo concede o selo (+30) uma única vez', () => {
    const a = R.applyFinish(R.emptyState(), { moduleId: 'clima', hits: 9, total: 12 });
    expect(a.passed).to.equal(true);
    expect(a.gained).to.equal(30);
    expect(a.state.passed).to.deep.equal(['clima']);
    const b = R.applyFinish(a.state, { moduleId: 'clima', hits: 12, total: 12 });
    expect(b.gained).to.equal(20); // só o "Gabarito Perfeito"; o selo não repete
  });
  it('reprovado não conclui o módulo', () => {
    const r = R.applyFinish(R.emptyState(), { moduleId: 'clima', hits: 8, total: 12 });
    expect(r.passed).to.equal(false);
    expect(r.state.passed).to.deep.equal([]);
  });
  it('concluir os 5 módulos concede "Mestre Sustentável" (+50)', () => {
    let st = R.emptyState();
    ['clima', 'bio', 'res', 'agua'].forEach((id) => {
      st = R.applyFinish(st, { moduleId: id, hits: 9, total: 12 }).state;
    });
    expect(st.ach).to.not.include('mestre');
    const r = R.applyFinish(st, { moduleId: 'cons', hits: 9, total: 12 });
    expect(r.state.ach).to.include('mestre');
  });
  it('jornada perfeita soma exatamente 550 XP e chega ao nível 6', () => {
    let st = R.emptyState();
    R.MODULES.forEach((m) => {
      for (let i = 0; i < 12; i += 1) st = R.applyAnswer(st, { qkey: `${m.id}-${i}`, right: true, streak: i + 1 }).state;
      st = R.applyFinish(st, { moduleId: m.id, hits: 12, total: 12 }).state;
    });
    expect(st.xp).to.equal(R.MAX_XP);
    expect(R.levelOf(st.xp)).to.equal(6);
    expect(st.ach).to.have.length(15);
  });
});

describe('Rotas /quiz (sem banco)', () => {
  let server;
  let base;
  before((done) => {
    server = http.createServer(app).listen(0, () => {
      base = `http://127.0.0.1:${server.address().port}`;
      done();
    });
  });
  after((done) => server.close(done));
  const call = (path, opts = {}) =>
    fetch(base + path, { ...opts, headers: { 'Content-Type': 'application/json' }, body: opts.body ? JSON.stringify(opts.body) : undefined });

  ['/api/v1/quiz/me', '/api/v1/quiz/modules'].forEach((p) =>
    it(`GET ${p} exige autenticação`, async () => {
      expect((await call(p)).status).to.equal(401);
    })
  );
  it('POST start exige autenticação', async () => {
    expect((await call('/api/v1/quiz/modules/1/start', { method: 'POST' })).status).to.be.oneOf([401, 403]);
  });
});
