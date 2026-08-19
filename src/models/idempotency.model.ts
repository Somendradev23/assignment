import { Knex } from 'knex';
import { db } from '../config/db';

export interface IdempotencyRecord {
  id: number;
  customer_id: number;
  idempotency_key: string;
  request_hash: string;
  booking_id: number | null;
  response_status: number;
  response_body: unknown;
  created_at: Date | string;
}

export async function findIdempotencyRecord(
  customerId: number,
  key: string,
): Promise<IdempotencyRecord | undefined> {
  return db('idempotency_keys')
    .where({ customer_id: customerId, idempotency_key: key })
    .first<IdempotencyRecord>();
}

export async function insertIdempotencyRecord(
  trx: Knex.Transaction,
  params: {
    customerId: number;
    key: string;
    requestHash: string;
    bookingId: number;
    responseStatus: number;
    responseBody: unknown;
  },
): Promise<void> {
  await trx('idempotency_keys').insert({
    customer_id: params.customerId,
    idempotency_key: params.key,
    request_hash: params.requestHash,
    booking_id: params.bookingId,
    response_status: params.responseStatus,
    response_body: JSON.stringify(params.responseBody),
  });
}
