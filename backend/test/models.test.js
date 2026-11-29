// Validação dos schemas do Mongoose (não precisa de banco de dados).
process.env.NODE_ENV = 'test';
const { expect } = require('chai');
const mongoose = require('mongoose');
const { Question, Content, Challenge, Score, User } = require('../src/models');

const oid = () => new mongoose.Types.ObjectId();

describe('Modelos (validação offline)', () => {
  describe('Questão', () => {
    it('rejeita correctIndex fora do intervalo das alternativas', () => {
      const q = new Question({ challenge: oid(), statement: 'Pergunta?', options: ['a', 'b'], correctIndex: 5 });
      expect(q.validateSync().errors).to.have.property('correctIndex');
    });
    it('rejeita menos de 2 alternativas', () => {
      const q = new Question({ challenge: oid(), statement: 'Pergunta?', options: ['a'], correctIndex: 0 });
      expect(q.validateSync().errors).to.have.property('options');
    });
    it('aceita uma questão válida', () => {
      const q = new Question({ challenge: oid(), statement: 'Pergunta?', options: ['a', 'b', 'c'], correctIndex: 2 });
      expect(q.validateSync()).to.equal(undefined);
    });
  });

  describe('XP padrão', () => {
    it('conteúdo: artigo 10, vídeo 15, infográfico 10', () => {
      const xp = (type) => new Content({ module: oid(), type, title: 't' }).xpReward;
      expect(xp('article')).to.equal(10);
      expect(xp('video')).to.equal(15);
      expect(xp('infographic')).to.equal(10);
    });
    it('desafio: quiz 30, missão 50', () => {
      const xp = (type) => new Challenge({ module: oid(), type, title: 't' }).xpReward;
      expect(xp('quiz')).to.equal(30);
      expect(xp('mission')).to.equal(50);
    });
  });

  describe('Idempotência de pontuação', () => {
    it('Score define índices únicos por (usuário, conteúdo), (usuário, desafio), (usuário, dia), (usuário, questão) e (usuário, conquista)', () => {
      const unique = Score.schema
        .indexes()
        .filter(([, opts]) => opts.unique)
        .map(([keys]) => Object.keys(keys).join('+'));
      expect(unique).to.have.members(['user+content', 'user+challenge', 'user+dayKey', 'user+questionKey', 'user+achievementId']);
    });
  });

  describe('Usuário', () => {
    it('toJSON não expõe hash de senha nem refresh tokens', () => {
      const u = new User({ name: 'Ana', email: 'ana@exemplo.com', passwordHash: 'x', refreshTokens: [{ hash: 'h' }] });
      const json = u.toJSON();
      expect(json).to.not.have.property('passwordHash');
      expect(json).to.not.have.property('refreshTokens');
    });
    it('exige e-mail e nome', () => {
      const errs = new User({}).validateSync().errors;
      expect(errs).to.have.property('email');
      expect(errs).to.have.property('name');
    });
  });
});
