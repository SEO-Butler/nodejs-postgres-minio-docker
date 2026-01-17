import { validateEnv, EnvConfig } from './env.js';

const env = validateEnv();

export const config = {
  nodeEnv: env.NODE_ENV,
  port: env.PORT,
  logLevel: env.LOG_LEVEL,
  corsOrigin: env.CORS_ORIGIN,
  maxFileSize: env.MAX_FILE_SIZE,

  database: {
    user: env.POSTGRES_USER,
    password: env.POSTGRES_PASSWORD,
    name: env.POSTGRES_DB,
    host: env.POSTGRES_HOST,
    port: env.POSTGRES_PORT,
    socketPath: env.POSTGRES_HOST.startsWith('/') ? env.POSTGRES_HOST : undefined,
  },

  storage: {
    endpoint: env.MINIO_ENDPOINT,
    accessKey: env.MINIO_ROOT_USER,
    secretKey: env.MINIO_ROOT_PASSWORD,
    bucket: env.MINIO_BUCKET,
  },
};

export type { EnvConfig };
