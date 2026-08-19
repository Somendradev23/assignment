import { Knex } from 'knex';
import { db } from '../config/db';

export interface OutboxRecord {
  id: number;
  booking_id: number;
  provider_id: number;
  status: 'PENDING' | 'ENQUEUED';
  created_at: Date | string;
  enqueued_at: Date | string | null;
}

export async function insertOutboxRows(
  trx: Knex.Transaction,
  bookingId: number,
  providerIds: number[],
): Promise<void> {
  if (providerIds.length === 0) return;
  await trx('notification_outbox')
    .insert(providerIds.map((pid) => ({ booking_id: bookingId, provider_id: pid })))
    .onConflict(['booking_id', 'provider_id'])
    .ignore();
}

export async function getPendingOutbox(limit = 100): Promise<OutboxRecord[]> {
  return db('notification_outbox').where({ status: 'PENDING' }).limit(limit).select('*');
}

export async function markOutboxEnqueued(id: number): Promise<void> {
  await db('notification_outbox')
    .where({ id })
    .update({ status: 'ENQUEUED', enqueued_at: db.fn.now() });
}
