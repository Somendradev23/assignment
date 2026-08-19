import knex, { Knex } from 'knex';
import { env } from './env';

const config: Knex.Config = {
  client: 'mysql2',
  connection: {
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    database: env.db.database,
    dateStrings: false,
    timezone: 'Z',
    supportBigNumbers: true,
  },
  pool: {
    min: 2,
    max: env.db.connectionLimit,
  },
};

export const db: Knex = knex(config);

export async function closeDb(): Promise<void> {
  await db.destroy();
}
