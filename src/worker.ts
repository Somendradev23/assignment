import { startNotificationWorker } from './queues/notification.worker';
import { dispatchOutbox } from './queues/notification.queue';
import { closeDb } from './config/db';

async function main(): Promise<void> {
  const { stop } = startNotificationWorker();
  console.log('Notification worker started. Waiting for jobs...');

  const dispatched = await dispatchOutbox().catch(() => 0);
  if (dispatched > 0) {
    console.log(`Dispatched ${dispatched} pending outbox notification(s) on startup`);
  }

  const shutdown = async (signal: string): Promise<void> => {
    console.log(`\n${signal} received, stopping worker...`);
    await stop();
    await closeDb();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('Worker failed to start:', err);
  process.exit(1);
});
