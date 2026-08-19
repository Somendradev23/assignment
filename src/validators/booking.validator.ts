import { z } from 'zod';

export const createBookingSchema = z.object({
  serviceType: z.string().min(1).max(120),
  serviceAreaId: z.coerce.number().int().positive(),

  scheduledAt: z
    .string()
    .datetime({ message: 'scheduledAt must be an ISO 8601 datetime (e.g. 2026-09-01T10:00:00Z)' })
    .refine((v) => new Date(v).getTime() > Date.now(), {
      message: 'scheduledAt must be in the future',
    }),
  address: z.string().min(1).max(1000),
});

export const bookingIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const listBookingsQuerySchema = z.object({
  status: z
    .enum(['PENDING', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'])
    .optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
