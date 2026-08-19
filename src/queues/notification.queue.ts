import { Queue, JobsOptions } from 'bullmq';
import { redisConnectionOptions } from '../config/redis';
import { env } from '../config/env';
import { getPendingOutbox, markOutboxEnqueued } from '../models/outbox.model';

export const NOTIFICATION_QUEUE_NAME = 'provider-notifications';

export interface NotificationJobData {
  bookingId: number;
  providerId: number;
}


export function notificationJobId(bookingId: number, providerId: number): string {
  return `notif:${bookingId}:${providerId}`;
}


export const notificationQueue = new Queue<NotificationJobData>(NOTIFICATION_QUEUE_NAME, {
  connection: redisConnectionOptions,
  defaultJobOptions: {
    attempts: env.notifications.attempts,
    backoff: { type: 'exponential', delay: env.notifications.backoffMs },
    removeOnComplete: 1000,
    removeOnFail: 5000,
  },
});

export async function enqueueNotification(
  data: NotificationJobData,
  opts?: JobsOptions,
): Promise<void> {
  await notificationQueue.add('notify-provider', data, {
    jobId: notificationJobId(data.bookingId, data.providerId),
    ...opts,
  });
}

export async function dispatchOutbox(batchSize = 100): Promise<number> {
  const rows = await getPendingOutbox(batchSize);
  let dispatched = 0;
  for (const row of rows) {
    await enqueueNotification({ bookingId: row.booking_id, providerId: row.provider_id });
    await markOutboxEnqueued(row.id);
    dispatched += 1;
  }
  return dispatched;
}
