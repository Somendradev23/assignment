import { Knex } from 'knex';
import { db } from '../config/db';
import { BookingRow, BookingStatus } from '../types';

export interface BookingListFilter {
  status?: BookingStatus;
  page: number;
  pageSize: number;
}

export function serializeBooking(row: BookingRow) {
  const toIso = (v: Date | string | null): string | null => {
    if (v === null) return null;
    return v instanceof Date ? v.toISOString() : new Date(v).toISOString();
  };
  return {
    id: row.id,
    customerId: row.customer_id,
    providerId: row.provider_id,
    serviceAreaId: row.service_area_id,
    serviceType: row.service_type,
    scheduledAt: toIso(row.scheduled_at),
    address: row.address,
    status: row.status,
    createdAt: toIso(row.created_at),
    acceptedAt: toIso(row.accepted_at),
    updatedAt: toIso(row.updated_at),
  };
}

export async function insertBooking(
  trx: Knex.Transaction,
  params: {
    customerId: number;
    serviceAreaId: number;
    serviceType: string;
    scheduledAt: string;
    address: string;
  },
): Promise<number> {
  const [id] = await trx('bookings').insert({
    customer_id: params.customerId,
    service_area_id: params.serviceAreaId,
    service_type: params.serviceType,
    scheduled_at: new Date(params.scheduledAt),
    address: params.address,
    status: 'PENDING',
  });
  return id;
}

export async function findBookingById(id: number): Promise<BookingRow | undefined> {
  return db('bookings').where({ id }).first<BookingRow>();
}

export async function listBookingsForCustomer(
  customerId: number,
  filter: BookingListFilter,
): Promise<BookingRow[]> {
  const q = db('bookings').where({ customer_id: customerId });
  if (filter.status) q.andWhere('status', filter.status);
  return q
    .orderBy('created_at', 'desc')
    .limit(filter.pageSize)
    .offset((filter.page - 1) * filter.pageSize);
}

export async function listAllBookings(filter: BookingListFilter): Promise<BookingRow[]> {
  const q = db('bookings');
  if (filter.status) q.where('status', filter.status);
  return q
    .orderBy('created_at', 'desc')
    .limit(filter.pageSize)
    .offset((filter.page - 1) * filter.pageSize);
}

export async function listAvailableForAreas(
  areaIds: number[],
  filter: BookingListFilter,
): Promise<BookingRow[]> {
  if (areaIds.length === 0) return [];
  return db('bookings')
    .whereIn('service_area_id', areaIds)
    .andWhere('status', 'PENDING')
    .orderBy('scheduled_at', 'asc')
    .limit(filter.pageSize)
    .offset((filter.page - 1) * filter.pageSize);
}
