class ApiError extends Error {
  constructor(status, message, code = 'ERROR', details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  static badRequest(message = 'Requisição inválida.', details, code = 'BAD_REQUEST') {
    return new ApiError(400, message, code, details);
  }
  static unauthorized(message = 'Não autenticado.', code = 'UNAUTHORIZED') {
    return new ApiError(401, message, code);
  }
  static forbidden(message = 'Acesso negado.', code = 'FORBIDDEN') {
    return new ApiError(403, message, code);
  }
  static notFound(message = 'Recurso não encontrado.', code = 'NOT_FOUND') {
    return new ApiError(404, message, code);
  }
  static conflict(message = 'Conflito.', code = 'CONFLICT') {
    return new ApiError(409, message, code);
  }
}

module.exports = ApiError;
