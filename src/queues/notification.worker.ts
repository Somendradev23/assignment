import { Worker, Job } from 'bullmq';
import { redisConnectionOptions } from '../config/redis';
import { env } from '../config/env';
import {
  NOTIFICATION_QUEUE_NAME,
  NotificationJobData,
  dispatchOutbox,
} from './notification.queue';
import { findBookingById } from '../models/booking.model';
import { findUserById } from '../models/user.model';


async function processNotification(job: Job<NotificationJobData>): Promise<void> {
  const { bookingId, providerId } = job.data;

  const booking = await findBookingById(bookingId);
  if (!booking) {
    console.warn(`[notify] booking ${bookingId} not found; skipping job ${job.id}`);
    return;
  }

  const provider = await findUserById(providerId);
  if (!provider) {
    console.warn(`[notify] provider ${providerId} not found; skipping job ${job.id}`);
    return;
  }


  console.log(
    `[notify] New booking #${booking.id} (${booking.service_type}) available in area ` +
    `${booking.service_area_id} -> provider ${provider.email} (attempt ${job.attemptsMade + 1})`,
  );
}

export function startNotificationWorker(): { worker: Worker; stop: () => Promise<void> } {
  const worker = new Worker<NotificationJobData>(NOTIFICATION_QUEUE_NAME, processNotification, {
    connection: redisConnectionOptions,
    concurrency: 5,
  });

  worker.on('completed', (job) => {
    console.log(`[notify] job ${job.id} completed`);
  });

  worker.on('failed', (job, err) => {
    const attempts = job?.attemptsMade ?? 0;
    const max = job?.opts.attempts ?? env.notifications.attempts;
    if (attempts >= max) {
      console.error(`[notify] job ${job?.id} FAILED permanently after ${attempts} attempts: ${err.message}`);
    } else {
      console.warn(`[notify] job ${job?.id} failed (attempt ${attempts}/${max}), will retry: ${err.message}`);
    }
  });

  worker.on('error', (err) => {
    console.error('[notify] worker error:', err.message);
  });
  const sweeper = setInterval(() => {
    dispatchOutbox().catch((err) => {
      console.error('[outbox] sweep failed:', err.message);
    });
  }, env.notifications.outboxSweepIntervalMs);
  sweeper.unref?.();

  const stop = async (): Promise<void> => {
    clearInterval(sweeper);
    await worker.close();
  };

  return { worker, stop };
}
