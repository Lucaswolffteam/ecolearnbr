const router = require('express').Router();
const ctrl = require('../controllers/auth.controller');
const validate = require('../middlewares/validate');
const { authenticate } = require('../middlewares/auth');
const { authLimiter } = require('../middlewares/rateLimit');
const v = require('../validators');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { passport } = require('../config/passport');

router.post('/register', authLimiter, validate({ body: v.register }), ctrl.register);
router.post('/login', authLimiter, validate({ body: v.login }), ctrl.login);
router.post('/refresh', authLimiter, ctrl.refresh);
router.post('/logout', ctrl.logout);
router.get('/me', authenticate, ctrl.me);

// ----- Login social Google (RF01) -----
const googleEnabled = (_req, _res, next) =>
  env.google.clientId && env.google.clientSecret
    ? next()
    : next(new ApiError(501, 'Login com Google não configurado.', 'GOOGLE_DISABLED'));

router.get(
  '/google',
  googleEnabled,
  passport.authenticate('google', { scope: ['profile', 'email'], session: false })
);
router.get(
  '/google/callback',
  googleEnabled,
  passport.authenticate('google', { session: false, failureRedirect: `${env.frontendUrl}/?auth=failed` }),
  ctrl.googleCallback
);

module.exports = router;
