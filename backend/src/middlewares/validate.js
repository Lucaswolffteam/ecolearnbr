const { ZodError } = require('zod');
const ApiError = require('../utils/ApiError');

// validate({ body, query, params }) — substitui os campos pelos valores validados/sanitizados
// (chaves desconhecidas são removidas, o que impede mass assignment).
const validate = (schemas) => (req, _res, next) => {
  try {
    for (const key of ['params', 'query', 'body']) {
      if (schemas[key]) req[key] = schemas[key].parse(req[key] || {});
    }
    next();
  } catch (err) {
    if (err instanceof ZodError) {
      return next(
        ApiError.badRequest(
          'Dados inválidos.',
          err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
          'VALIDATION_ERROR'
        )
      );
    }
    return next(err);
  }
};

module.exports = validate;
