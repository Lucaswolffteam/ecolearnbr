// Painel administrativo (RF09) — exige autenticação e papel "admin".
const router = require('express').Router();
const validate = require('../middlewares/validate');
const { authenticate, authorize } = require('../middlewares/auth');
const v = require('../validators');
const admin = require('../controllers/admin.controller');

router.use(authenticate, authorize('admin'));

const id = { params: v.idParam };

// Módulos
router.get('/modules', admin.modules.list);
router.post('/modules', validate({ body: v.moduleBody }), admin.modules.create);
router.get('/modules/:id', validate(id), admin.modules.get);
router.put('/modules/:id', validate({ ...id, body: v.moduleUpdate }), admin.modules.update);
router.delete('/modules/:id', validate(id), admin.modules.remove);

// Conteúdos
router.get('/contents', admin.contents.list);
router.post('/contents', validate({ body: v.contentBody }), admin.contents.create);
router.get('/contents/:id', validate(id), admin.contents.get);
router.put('/contents/:id', validate({ ...id, body: v.contentUpdate }), admin.contents.update);
router.delete('/contents/:id', validate(id), admin.contents.remove);

// Desafios e questões
router.get('/challenges', admin.challenges.list);
router.post('/challenges', validate({ body: v.challengeBody }), admin.challenges.create);
router.get('/challenges/:id', validate(id), admin.challenges.get);
router.put('/challenges/:id', validate({ ...id, body: v.challengeUpdate }), admin.challenges.update);
router.delete('/challenges/:id', validate(id), admin.challenges.remove);
router.post('/challenges/:id/questions', validate({ ...id, body: v.questionBody }), admin.questions.create);
router.put('/questions/:id', validate({ ...id, body: v.questionUpdate }), admin.questions.update);
router.delete('/questions/:id', validate(id), admin.questions.remove);

// Badges
router.get('/badges', admin.badges.list);
router.post('/badges', validate({ body: v.badgeBody }), admin.badges.create);
router.put('/badges/:id', validate({ ...id, body: v.badgeUpdate }), admin.badges.update);
router.delete('/badges/:id', validate(id), admin.badges.remove);

// Usuários
router.get('/users', validate({ query: v.adminUsersQuery }), admin.listUsers);
router.patch('/users/:id', validate({ ...id, body: v.userPatch }), admin.patchUser);

// Relatórios e notificações
router.get('/reports/overview', admin.reportOverview);
router.get('/reports/challenges', admin.reportChallenges);
router.post('/notifications/remind-inactive', validate({ body: v.remindBody }), admin.remindInactive);

module.exports = router;
