const ApiError = require('../utils/ApiError');

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

// Defesa contra CSRF para autenticação por cookie: requisições que alteram estado e carregam
// cookies de sessão precisam enviar o cabeçalho X-Requested-With. Um formulário de outro site
// não consegue enviá-lo, e uma requisição cross-origin via fetch exige preflight do CORS.
function csrfGuard(req, _res, next) {
  if (SAFE.has(req.method)) return next();
  const hasBearer = (req.headers.authorization || '').startsWith('Bearer ');
  if (hasBearer) return next();
  const hasSessionCookie = req.cookies && (req.cookies.access_token || req.cookies.refresh_token);
  if (!hasSessionCookie) return next();
  if (req.get('x-requested-with') === 'XMLHttpRequest') return next();
  return next(ApiError.forbidden('Cabeçalho X-Requested-With ausente.', 'CSRF_BLOCKED'));
}

module.exports = csrfGuard;
