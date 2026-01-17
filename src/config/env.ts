import { Type, Static } from '@sinclair/typebox';
import { Value } from '@sinclair/typebox/value';

const EnvSchema = Type.Object({
  NODE_ENV: Type.Union([
    Type.Literal('development'),
    Type.Literal('production'),
    Type.Literal('test'),
  ], { default: 'development' }),
  PORT: Type.Number({ default: 3000, minimum: 1, maximum: 65535 }),
  LOG_LEVEL: Type.Union([
    Type.Literal('fatal'),
    Type.Literal('error'),
    Type.Literal('warn'),
    Type.Literal('info'),
    Type.Literal('debug'),
    Type.Literal('trace'),
  ], { default: 'info' }),

  POSTGRES_USER: Type.String({ minLength: 1, default: 'appuser' }),
  POSTGRES_PASSWORD: Type.String({ minLength: 1, default: 'changeme' }),
  POSTGRES_DB: Type.String({ default: 'app' }),
  POSTGRES_HOST: Type.String({ default: '/var/run/postgresql' }),
  POSTGRES_PORT: Type.Number({ default: 5432 }),

  MINIO_ROOT_USER: Type.String({ minLength: 3, default: 'minioadmin' }),
  MINIO_ROOT_PASSWORD: Type.String({ minLength: 8, default: 'minioadmin' }),
  MINIO_ENDPOINT: Type.String({ default: 'http://localhost:9000' }),
  MINIO_BUCKET: Type.String({ default: 'uploads' }),

  CORS_ORIGIN: Type.String({ default: '*' }),
  MAX_FILE_SIZE: Type.Number({ default: 52428800 }),
});

export type EnvConfig = Static<typeof EnvSchema>;

export function validateEnv(): EnvConfig {
  const env = {
    NODE_ENV: process.env.NODE_ENV,
    PORT: process.env.PORT ? parseInt(process.env.PORT, 10) : undefined,
    LOG_LEVEL: process.env.LOG_LEVEL,
    POSTGRES_USER: process.env.POSTGRES_USER,
    POSTGRES_PASSWORD: process.env.POSTGRES_PASSWORD,
    POSTGRES_DB: process.env.POSTGRES_DB,
    POSTGRES_HOST: process.env.POSTGRES_HOST,
    POSTGRES_PORT: process.env.POSTGRES_PORT ? parseInt(process.env.POSTGRES_PORT, 10) : undefined,
    MINIO_ROOT_USER: process.env.MINIO_ROOT_USER,
    MINIO_ROOT_PASSWORD: process.env.MINIO_ROOT_PASSWORD,
    MINIO_ENDPOINT: process.env.MINIO_ENDPOINT,
    MINIO_BUCKET: process.env.MINIO_BUCKET,
    CORS_ORIGIN: process.env.CORS_ORIGIN,
    MAX_FILE_SIZE: process.env.MAX_FILE_SIZE ? parseInt(process.env.MAX_FILE_SIZE, 10) : undefined,
  };

  const config = Value.Default(EnvSchema, env) as EnvConfig;

  if (!Value.Check(EnvSchema, config)) {
    const errors = [...Value.Errors(EnvSchema, config)];
    const messages = errors.map(e => `${e.path}: ${e.message}`).join('\n');
    throw new Error(`Invalid environment configuration:\n${messages}`);
  }

  return config;
}
