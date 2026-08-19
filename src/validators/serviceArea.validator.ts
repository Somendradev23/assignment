import { z } from 'zod';

export const createServiceAreaSchema = z.object({
  name: z.string().min(1).max(120),
});

export const assignProviderSchema = z.object({
  providerId: z.coerce.number().int().positive(),
});

export const serviceAreaIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});
