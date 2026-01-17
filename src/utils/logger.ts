import { pino, Logger, LoggerOptions, stdTimeFunctions } from 'pino';

const options: LoggerOptions = {
  level: process.env.LOG_LEVEL || 'info',
  base: {
    service: 'nodejs-app',
    version: process.env.npm_package_version || '1.0.0',
  },
  timestamp: stdTimeFunctions.isoTime,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'res.headers["set-cookie"]',
      'password',
      'secret',
      'token',
    ],
    remove: true,
  },
};

if (process.env.NODE_ENV === 'development') {
  options.transport = {
    target: 'pino-pretty',
    options: {
      colorize: true,
      translateTime: 'HH:MM:ss.l',
      ignore: 'pid,hostname',
    },
  };
}

export const logger: Logger = pino(options);
