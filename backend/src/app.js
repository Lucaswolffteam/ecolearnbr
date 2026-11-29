const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const mongoSanitize = require('express-mongo-sanitize');
const morgan = require('morgan');
const mongoose = require('mongoose');

const env = require('./config/env');
const { getRedis } = require('./config/redis');
const { configurePassport, passport } = require('./config/passport');
const ApiError = require('./utils/ApiError');
const csrfGuard = require('./middlewares/csrf');
const { globalLimiter } = require('./middlewares/rateLimit');
const { notFound, errorHandler } = require('./middlewares/error');
const routes = require('./routes');

const app = express();

app.set('trust proxy', 1); // atrás do ALB/CloudFront na AWS
app.disable('x-powered-by');

app.use(helmet());
app.use(
  cors({
    origin: (origin, cb) =>
      !origin || env.corsOrigins.includes(origin)
        ? cb(null, true)
        : cb(ApiError.forbidden('Origem não permitida pelo CORS.', 'CORS_BLOCKED')),
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  })
);
app.use(compression());
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());
app.use(mongoSanitize()); // remove operadores "$" e "." de entradas (injeção NoSQL)
if (!env.isTest) app.use(morgan(env.isProd ? 'combined' : 'dev'));

configurePassport();
app.use(passport.initialize());

// Health check (ALB/ECS e Docker): 503 se o MongoDB estiver fora.
app.get('/health', (_req, res) => {
  const mongo = mongoose.connection.readyState === 1;
  const redis = env.redisUrl ? (getRedis() ? 'up' : 'down') : 'disabled';
  res.status(mongo ? 200 : 503).json({
    status: mongo ? 'ok' : 'degraded',
    uptime: Math.round(process.uptime()),
    mongo: mongo ? 'up' : 'down',
    redis,
  });
});

app.use('/api/v1', globalLimiter, csrfGuard, routes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
