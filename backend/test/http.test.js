// Testes HTTP que NÃO dependem de MongoDB: validação, autenticação, CORS e rotas inexistentes.
process.env.NODE_ENV = 'test';
const { expect } = require('chai');
const http = require('http');
const app = require('../src/app');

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
  fetch(base + path, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });

describe('API (sem banco de dados)', () => {
  it('GET /health responde 503 quando o MongoDB não está conectado', async () => {
    const res = await call('/health');
    expect(res.status).to.equal(503);
    expect((await res.json()).mongo).to.equal('down');
  });

  it('rota inexistente retorna 404 em JSON', async () => {
    const res = await call('/api/v1/nao-existe');
    expect(res.status).to.equal(404);
    expect((await res.json()).error.code).to.equal('ROUTE_NOT_FOUND');
  });

  it('cadastro rejeita senha curta (RNF02: validação de entrada)', async () => {
    const res = await call('/api/v1/auth/register', {
      method: 'POST',
      body: { name: 'Ana', email: 'ana@exemplo.com', password: '123' },
    });
    expect(res.status).to.equal(400);
    const body = await res.json();
    expect(body.error.code).to.equal('VALIDATION_ERROR');
    expect(body.error.details.some((d) => d.path === 'password')).to.equal(true);
  });

  it('cadastro rejeita e-mail inválido', async () => {
    const res = await call('/api/v1/auth/register', {
      method: 'POST',
      body: { name: 'Ana', email: 'nao-e-email', password: 'senha12345' },
    });
    expect(res.status).to.equal(400);
  });

  it('login rejeita corpo com operador NoSQL (injeção)', async () => {
    const res = await call('/api/v1/auth/login', {
      method: 'POST',
      body: { email: { $gt: '' }, password: { $gt: '' } },
    });
    expect(res.status).to.equal(400);
  });

  it('rota protegida sem token retorna 401', async () => {
    const res = await call('/api/v1/users/me/progress');
    expect(res.status).to.equal(401);
  });

  it('token inválido retorna 401', async () => {
    const res = await call('/api/v1/auth/me', { headers: { Authorization: 'Bearer lixo.lixo.lixo' } });
    expect(res.status).to.equal(401);
  });

  it('rotas de admin exigem autenticação', async () => {
    const res = await call('/api/v1/admin/reports/overview');
    expect(res.status).to.equal(401);
  });

  it('ID inválido em parâmetro retorna 400', async () => {
    const res = await call('/api/v1/modules/123', { headers: { Authorization: 'Bearer x' } });
    expect(res.status).to.equal(400);
  });

  it('CSRF: POST com cookie de sessão sem X-Requested-With é bloqueado', async () => {
    const res = await call('/api/v1/auth/logout', { method: 'POST', headers: { Cookie: 'access_token=abc' } });
    expect(res.status).to.equal(403);
    expect((await res.json()).error.code).to.equal('CSRF_BLOCKED');
  });

  it('CORS: origem não autorizada é bloqueada', async () => {
    const res = await call('/api/v1/badges', { headers: { Origin: 'https://site-malicioso.example' } });
    expect(res.status).to.equal(403);
  });

  it('login Google retorna 501 quando não configurado', async () => {
    const res = await call('/api/v1/auth/google', { redirect: 'manual' });
    expect(res.status).to.equal(501);
  });

  it('envia cabeçalhos de segurança do Helmet', async () => {
    const res = await call('/health');
    expect(res.headers.get('x-content-type-options')).to.equal('nosniff');
    expect(res.headers.get('x-powered-by')).to.equal(null);
  });
});
