const http = require('http');
const env = require('./config/env');
require('./models'); // registra todos os modelos antes de conectar
const app = require('./app');
const { connectDb, disconnectDb } = require('./config/db');
const { connectRedis, disconnectRedis } = require('./config/redis');
const rankingSocket = require('./sockets/ranking.socket');
const ranking = require('./services/ranking.service');
const logger = require('./utils/logger');

async function main() {
  await connectDb();
  const redis = connectRedis();

  const server = http.createServer(app);
  rankingSocket.init(server, env.corsOrigins);

  // Quando o Redis ficar pronto, reconstrói o ranking a partir do MongoDB.
  if (redis) redis.once('ready', () => ranking.rebuild().catch((e) => logger.warn('rebuild:', e.message)));

  server.listen(env.port, () => logger.info(`EcoLearn API em http://localhost:${env.port} (${env.nodeEnv})`));

  let closing = false;
  const shutdown = async (signal) => {
    if (closing) return;
    closing = true;
    logger.info(`${signal} recebido — encerrando...`);
    rankingSocket.close();
    server.close(async () => {
      await disconnectRedis();
      await disconnectDb();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref(); // força saída se travar
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  logger.error('Falha ao iniciar a API:', err);
  process.exit(1);
});
