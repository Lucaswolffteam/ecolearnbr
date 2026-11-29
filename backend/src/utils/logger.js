const isTest = process.env.NODE_ENV === 'test';

const fmt = (level, args) => [`[${new Date().toISOString()}] ${level}`, ...args];

module.exports = {
  info: (...a) => !isTest && console.log(...fmt('INFO ', a)),
  warn: (...a) => !isTest && console.warn(...fmt('WARN ', a)),
  error: (...a) => !isTest && console.error(...fmt('ERROR', a)),
};
