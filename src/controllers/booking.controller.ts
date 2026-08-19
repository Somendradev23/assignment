import { Request, Response } from 'express';
import * as bookingService from '../services/booking.service';
import { AppError } from '../utils/AppError';
import { BookingListFilter } from '../models/booking.model';
import { BookingStatus } from '../types';

function listFilterFromQuery(req: Request): BookingListFilter {
  return {
    status: req.query.status as BookingStatus | undefined,
    page: Number(req.query.page ?? 1),
    pageSize: Number(req.query.pageSize ?? 20),
  };
}

export async function create(req: Request, res: Response): Promise<void> {
  const idempotencyKey = req.header('Idempotency-Key');
  if (!idempotencyKey || idempotencyKey.trim() === '') {
    throw AppError.badRequest('Missing required Idempotency-Key header');
  }

  const result = await bookingService.createBooking(req.user!.id, idempotencyKey.trim(), {
    serviceType: req.body.serviceType,
    serviceAreaId: req.body.serviceAreaId,
    scheduledAt: req.body.scheduledAt,
    address: req.body.address,
  });

  res.setHeader('Idempotent-Replayed', String(result.replayed));
  res.status(result.status).json({ booking: result.body });
}

export async function list(req: Request, res: Response): Promise<void> {
  const bookings = await bookingService.listBookingsForUser(req.user!, listFilterFromQuery(req));
  res.status(200).json({ bookings });
}

export async function available(req: Request, res: Response): Promise<void> {
  const bookings = await bookingService.listAvailableBookings(req.user!.id, listFilterFromQuery(req));
  res.status(200).json({ bookings });
}

export async function getOne(req: Request, res: Response): Promise<void> {
  const booking = await bookingService.getBookingForUser(req.user!, Number(req.params.id));
  res.status(200).json({ booking });
}

export async function accept(req: Request, res: Response): Promise<void> {
  const booking = await bookingService.acceptBooking(req.user!.id, Number(req.params.id));
  res.status(200).json({ booking });
}

export async function start(req: Request, res: Response): Promise<void> {
  const booking = await bookingService.startBooking(req.user!.id, Number(req.params.id));
  res.status(200).json({ booking });
}

export async function complete(req: Request, res: Response): Promise<void> {
  const booking = await bookingService.completeBooking(req.user!.id, Number(req.params.id));
  res.status(200).json({ booking });
}

export async function cancel(req: Request, res: Response): Promise<void> {
  const booking = await bookingService.cancelBooking(req.user!.id, Number(req.params.id));
  res.status(200).json({ booking });
}
