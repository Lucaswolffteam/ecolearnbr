const mongoose = require('mongoose');
const env = require('./env');
const logger = require('../utils/logger');

mongoose.set('strictQuery', true);

async function connectDb() {
  await mongoose.connect(env.mongoUri, { maxPoolSize: 20, serverSelectionTimeoutMS: 10000 });
  logger.info('MongoDB conectado.');
  // Garante que os índices únicos (idempotência de XP) existam antes de aceitar tráfego.
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
}

const disconnectDb = () => mongoose.disconnect();

module.exports = { connectDb, disconnectDb };
