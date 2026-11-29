const { Server } = require('socket.io');
const ranking = require('../services/ranking.service');
const logger = require('../utils/logger');

let io = null;
let timer = null;

async function snapshot() {
  const [weekly, global] = await Promise.all([
    ranking.top({ scope: 'weekly', limit: 10 }),
    ranking.top({ scope: 'global', limit: 10 }),
  ]);
  return { weekly, global, at: Date.now() };
}

// Socket.io do ranking em tempo real (RF06). O ranking é público; não exige autenticação.
function init(httpServer, corsOrigins) {
  io = new Server(httpServer, {
    cors: { origin: corsOrigins, credentials: true },
    serveClient: false,
  });

  io.on('connection', (socket) => {
    socket.join('ranking');
    snapshot()
      .then((data) => socket.emit('ranking:update', data))
      .catch((err) => logger.warn('socket ranking inicial:', err.message));
  });
  return io;
}

// Debounce de 1s: várias pontuações em sequência geram um único broadcast.
function emitUpdate() {
  if (!io || timer) return;
  timer = setTimeout(async () => {
    timer = null;
    try {
      io.to('ranking').emit('ranking:update', await snapshot());
    } catch (err) {
      logger.warn('socket ranking broadcast:', err.message);
    }
  }, 1000);
}

const close = () => (io ? io.close() : undefined);

module.exports = { init, emitUpdate, close };
