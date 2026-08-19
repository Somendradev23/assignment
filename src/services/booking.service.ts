import crypto from 'crypto';
import { db } from '../config/db';
import { AppError } from '../utils/AppError';
import { AuthUser, BookingRow, BookingStatus } from '../types';
import {
  BookingListFilter,
  findBookingById,
  insertBooking,
  listAllBookings,
  listAvailableForAreas,
  listBookingsForCustomer,
  serializeBooking,
} from '../models/booking.model';
import { serviceAreaExists, getProviderIdsForArea, getProviderAreaIds } from '../models/serviceArea.model';
import { insertOutboxRows } from '../models/outbox.model';
import {
  findIdempotencyRecord,
  insertIdempotencyRecord,
} from '../models/idempotency.model';
import { dispatchOutbox } from '../queues/notification.queue';

export interface CreateBookingInput {
  serviceType: string;
  serviceAreaId: number;
  scheduledAt: string;
  address: string;
}

function hashPayload(input: CreateBookingInput): string {
  const canonical = JSON.stringify({
    serviceType: input.serviceType,
    serviceAreaId: input.serviceAreaId,
    scheduledAt: input.scheduledAt,
    address: input.address,
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

interface CreateResult {
  status: number;
  body: unknown;
  replayed: boolean;
}


export async function createBooking(
  customerId: number,
  idempotencyKey: string,
  input: CreateBookingInput,
): Promise<CreateResult> {
  if (!(await serviceAreaExists(input.serviceAreaId))) {
    throw AppError.badRequest(`Service area ${input.serviceAreaId} does not exist`);
  }

  const requestHash = hashPayload(input);

  // Fast path: a prior request with this key already completed.
  const existing = await findIdempotencyRecord(customerId, idempotencyKey);
  if (existing) {
    if (existing.request_hash !== requestHash) {
      throw AppError.conflict(
        'Idempotency key was already used with a different request payload',
      );
    }
    const body =
      typeof existing.response_body === 'string'
        ? JSON.parse(existing.response_body)
        : existing.response_body;
    return { status: existing.response_status, body, replayed: true };
  }

  const eligibleProviderIds = await getProviderIdsForArea(input.serviceAreaId);

  try {
    const result = await db.transaction(async (trx) => {
      const bookingId = await insertBooking(trx, {
        customerId,
        serviceAreaId: input.serviceAreaId,
        serviceType: input.serviceType,
        scheduledAt: input.scheduledAt,
        address: input.address,
      });

      const row = await trx('bookings').where({ id: bookingId }).first<BookingRow>();
      const body = serializeBooking(row!);

      // Record notification intent atomically with the booking.
      await insertOutboxRows(trx, bookingId, eligibleProviderIds);

      // Persist the idempotency record in the same transaction. The unique
      // (customer_id, idempotency_key) constraint makes concurrent duplicates
      // fail here with ER_DUP_ENTRY.
      await insertIdempotencyRecord(trx, {
        customerId,
        key: idempotencyKey,
        requestHash,
        bookingId,
        responseStatus: 201,
        responseBody: body,
      });

      return { status: 201, body };
    });

    // Best-effort immediate dispatch; the worker's sweeper is the safety net.
    dispatchOutbox().catch(() => {
      /* swallowed: outbox sweeper will retry */
    });

    return { ...result, replayed: false };
  } catch (err) {
    const anyErr = err as { code?: string };
    if (anyErr.code === 'ER_DUP_ENTRY') {
      // A concurrent request with the same key won the race. Return its result
      // (or conflict if the payload differs).
      const now = await findIdempotencyRecord(customerId, idempotencyKey);
      if (now) {
        if (now.request_hash !== requestHash) {
          throw AppError.conflict(
            'Idempotency key was already used with a different request payload',
          );
        }
        const body =
          typeof now.response_body === 'string'
            ? JSON.parse(now.response_body)
            : now.response_body;
        return { status: now.response_status, body, replayed: true };
      }
    }
    throw err;
  }
}

const TERMINAL: BookingStatus[] = ['COMPLETED', 'CANCELLED'];


export async function acceptBooking(providerId: number, bookingId: number) {
  return db.transaction(async (trx) => {
    const booking = await trx('bookings').where({ id: bookingId }).forUpdate().first<BookingRow>();
    if (!booking) {
      throw AppError.notFound('Booking not found');
    }
    if (booking.status !== 'PENDING') {
      if (TERMINAL.includes(booking.status)) {
        throw AppError.conflict(`A ${booking.status} booking cannot be accepted`);
      }
      throw AppError.conflict('Booking has already been accepted');
    }

    const covers = await trx('provider_service_areas')
      .where({ provider_id: providerId, service_area_id: booking.service_area_id })
      .first();
    if (!covers) {
      throw AppError.forbidden('You are not assigned to this booking\'s service area');
    }

    const updated = await trx('bookings')
      .where({ id: bookingId, status: 'PENDING' })
      .update({
        status: 'ACCEPTED',
        provider_id: providerId,
        accepted_at: trx.fn.now(),
        updated_at: trx.fn.now(),
      });
    if (updated !== 1) {
      throw AppError.conflict('Booking has already been accepted');
    }

    const row = await trx('bookings').where({ id: bookingId }).first<BookingRow>();
    return serializeBooking(row!);
  });
}


async function transitionByProvider(
  providerId: number,
  bookingId: number,
  from: BookingStatus,
  to: BookingStatus,
) {
  return db.transaction(async (trx) => {
    const booking = await trx('bookings').where({ id: bookingId }).forUpdate().first<BookingRow>();
    if (!booking) {
      throw AppError.notFound('Booking not found');
    }

    if (booking.status !== from) {
      throw AppError.conflict(
        `Invalid status transition: booking is ${booking.status}, expected ${from}`,
      );
    }
    if (booking.provider_id !== providerId) {
      throw AppError.forbidden('Only the assigned provider can perform this action');
    }
    await trx('bookings')
      .where({ id: bookingId })
      .update({ status: to, updated_at: trx.fn.now() });
    const row = await trx('bookings').where({ id: bookingId }).first<BookingRow>();
    return serializeBooking(row!);
  });
}

export function startBooking(providerId: number, bookingId: number) {
  return transitionByProvider(providerId, bookingId, 'ACCEPTED', 'IN_PROGRESS');
}

export function completeBooking(providerId: number, bookingId: number) {
  return transitionByProvider(providerId, bookingId, 'IN_PROGRESS', 'COMPLETED');
}

export async function cancelBooking(customerId: number, bookingId: number) {
  return db.transaction(async (trx) => {
    const booking = await trx('bookings').where({ id: bookingId }).forUpdate().first<BookingRow>();
    if (!booking) {
      throw AppError.notFound('Booking not found');
    }
    if (booking.customer_id !== customerId) {
      throw AppError.forbidden('You can only cancel your own bookings');
    }
    if (booking.status !== 'PENDING') {
      throw AppError.conflict(
        `Only PENDING bookings can be cancelled (current status: ${booking.status})`,
      );
    }
    await trx('bookings')
      .where({ id: bookingId })
      .update({ status: 'CANCELLED', updated_at: trx.fn.now() });
    const row = await trx('bookings').where({ id: bookingId }).first<BookingRow>();
    return serializeBooking(row!);
  });
}

export async function getBookingForUser(user: AuthUser, bookingId: number) {
  const booking = await findBookingById(bookingId);
  if (!booking) {
    throw AppError.notFound('Booking not found');
  }

  if (user.role === 'ADMIN') {
    return serializeBooking(booking);
  }
  if (user.role === 'CUSTOMER') {
    if (booking.customer_id !== user.id) {
      throw AppError.forbidden('You do not have access to this booking');
    }
    return serializeBooking(booking);
  }

  if (booking.provider_id === user.id) {
    return serializeBooking(booking);
  }
  if (booking.status === 'PENDING') {
    const areaIds = await getProviderAreaIds(user.id);
    if (areaIds.includes(booking.service_area_id)) {
      return serializeBooking(booking);
    }
  }
  throw AppError.forbidden('You do not have access to this booking');
}

export async function listBookingsForUser(user: AuthUser, filter: BookingListFilter) {
  let rows: BookingRow[];
  if (user.role === 'ADMIN') {
    rows = await listAllBookings(filter);
  } else if (user.role === 'CUSTOMER') {
    rows = await listBookingsForCustomer(user.id, filter);
  } else {
    rows = await db('bookings')
      .where({ provider_id: user.id })
      .modify((qb) => {
        if (filter.status) qb.andWhere('status', filter.status);
      })
      .orderBy('created_at', 'desc')
      .limit(filter.pageSize)
      .offset((filter.page - 1) * filter.pageSize);
  }
  return rows.map(serializeBooking);
}

export async function listAvailableBookings(providerId: number, filter: BookingListFilter) {
  const areaIds = await getProviderAreaIds(providerId);
  const rows = await listAvailableForAreas(areaIds, filter);
  return rows.map(serializeBooking);
}
