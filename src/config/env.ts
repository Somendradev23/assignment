import dotenv from 'dotenv';

dotenv.config();

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function int(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (Number.isNaN(parsed)) {
    throw new Error(`Environment variable ${name} must be an integer`);
  }
  return parsed;
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: int('PORT', 3000),

  db: {
    host: required('DB_HOST', '127.0.0.1'),
    port: int('DB_PORT', 3306),
    user: required('DB_USER', 'booking'),
    password: process.env.DB_PASSWORD ?? '',
    database: required('DB_NAME', 'booking_service'),
    connectionLimit: int('DB_CONNECTION_LIMIT', 10),
  },

  redis: {
    host: required('REDIS_HOST', '127.0.0.1'),
    port: int('REDIS_PORT', 6379),
    password: process.env.REDIS_PASSWORD || undefined,
  },

  jwt: {
    secret: required('JWT_SECRET', 'dev-secret-change-me'),
    expiresIn: process.env.JWT_EXPIRES_IN ?? '1d',
  },

  bcryptSaltRounds: int('BCRYPT_SALT_ROUNDS', 10),

  seed: {
    adminEmail: process.env.SEED_ADMIN_EMAIL ?? 'admin@example.com',
    adminPassword: process.env.SEED_ADMIN_PASSWORD ?? 'Admin123!',
  },

  notifications: {
    attempts: int('NOTIFICATION_JOB_ATTEMPTS', 5),
    backoffMs: int('NOTIFICATION_BACKOFF_MS', 1000),
    outboxSweepIntervalMs: int('OUTBOX_SWEEP_INTERVAL_MS', 15000),
  },
} as const;

export type Env = typeof env;
