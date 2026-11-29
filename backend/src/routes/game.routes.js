// Rotas de jogo: usuário, módulos, conteúdos, desafios, ranking, badges e notificações.
const router = require('express').Router();
const validate = require('../middlewares/validate');
const { authenticate, optionalAuth } = require('../middlewares/auth');
const v = require('../validators');

const user = require('../controllers/user.controller');
const modules = require('../controllers/module.controller');
const contents = require('../controllers/content.controller');
const challenges = require('../controllers/challenge.controller');
const ranking = require('../controllers/ranking.controller');
const badges = require('../controllers/badge.controller');
const notifications = require('../controllers/notification.controller');
const quiz = require('../controllers/quiz.controller');

// ----- Usuário logado -----
router.get('/users/me/progress', authenticate, user.progress);
router.get('/users/me/badges', authenticate, user.badges);
router.get('/users/me/history', authenticate, validate({ query: v.paging }), user.history);
router.patch('/users/me', authenticate, validate({ body: v.updateMe }), user.updateMe);

// ----- Módulos e conteúdos -----
router.get('/modules', optionalAuth, modules.list);
router.get('/modules/:id', optionalAuth, validate({ params: v.idParam }), modules.get);
router.get('/contents/:id', authenticate, validate({ params: v.idParam }), contents.get);
router.post('/contents/:id/complete', authenticate, validate({ params: v.idParam }), contents.complete);

// ----- Desafios -----
router.get('/challenges/:id', authenticate, validate({ params: v.idParam }), challenges.get);
router.post(
  '/challenges/:id/submit',
  authenticate,
  validate({ params: v.idParam, body: v.submitQuiz }),
  challenges.submit
);
router.post(
  '/challenges/:id/complete',
  authenticate,
  validate({ params: v.idParam, body: v.completeMission }),
  challenges.complete
);

// ----- Quiz gamificado: 5 módulos x 12 questões, XP, conquistas e níveis (regras do site) -----
router.get('/quiz/me', authenticate, quiz.me);
router.get('/quiz/modules', authenticate, quiz.modules);
router.post('/quiz/modules/:order/start', authenticate, validate({ params: v.moduleOrderParam }), quiz.start);
router.post('/quiz/sessions/:id/answer', authenticate, validate({ params: v.idParam, body: v.quizAnswer }), quiz.answer);
router.post('/quiz/sessions/:id/finish', authenticate, validate({ params: v.idParam }), quiz.finish);

// ----- Ranking e badges -----
router.get('/ranking', validate({ query: v.rankingQuery }), ranking.top);
router.get('/ranking/me', authenticate, ranking.me);
router.get('/badges', badges.list);

// ----- Notificações -----
router.get('/notifications', authenticate, validate({ query: v.paging }), notifications.list);
router.post('/notifications/read-all', authenticate, notifications.markAllRead);
router.patch('/notifications/:id/read', authenticate, validate({ params: v.idParam }), notifications.markRead);

module.exports = router;
