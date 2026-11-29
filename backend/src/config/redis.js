const Redis = require('ioredis');
const env = require('./env');
const logger = require('../utils/logger');

let client = null;

// Redis é opcional: sem REDIS_URL (ou se cair), o ranking usa MongoDB como fallback.
function connectRedis() {
  if (!env.redisUrl) {
    logger.info('REDIS_URL não definido — ranking usará MongoDB.');
    return null;
  }
  client = new Redis(env.redisUrl, {
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    retryStrategy: (times) => Math.min(times * 200, 5000),
  });
  client.on('ready', () => logger.info('Redis conectado.'));
  client.on('error', (err) => logger.warn('Redis:', err.message));
  return client;
}

// Retorna o cliente apenas quando está pronto para uso.
const getRedis = () => (client && client.status === 'ready' ? client : null);

const disconnectRedis = async () => {
  if (client) await client.quit().catch(() => {});
};

module.exports = { connectRedis, getRedis, disconnectRedis };
