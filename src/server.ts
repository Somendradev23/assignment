import { createApp } from './app';
import { env } from './config/env';
import { db, closeDb } from './config/db';

async function main(): Promise<void> {
  await db.raw('SELECT 1');

  const app = createApp();
  const server = app.listen(env.port, () => {

    console.log(`API listening on http://localhost:${env.port} (${env.nodeEnv})`);
  });

  const shutdown = async (signal: string): Promise<void> => {

    console.log(`\n${signal} received, shutting down...`);
    server.close(async () => {
      await closeDb();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {

  console.error('Failed to start server:', err);
  process.exit(1);
});
