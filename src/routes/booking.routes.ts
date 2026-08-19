import { Router } from 'express';
import * as controller from '../controllers/booking.controller';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import { authenticate, authorize } from '../middleware/auth';
import {
  bookingIdParamSchema,
  createBookingSchema,
  listBookingsQuerySchema,
} from '../validators/booking.validator';

const router = Router();

router.use(authenticate);

router.post(
  '/',
  authorize('CUSTOMER'),
  validate({ body: createBookingSchema }),
  asyncHandler(controller.create),
);

router.get('/', validate({ query: listBookingsQuerySchema }), asyncHandler(controller.list));

router.get(
  '/available',
  authorize('PROVIDER'),
  validate({ query: listBookingsQuerySchema }),
  asyncHandler(controller.available),
);

router.get('/:id', validate({ params: bookingIdParamSchema }), asyncHandler(controller.getOne));

router.post(
  '/:id/accept',
  authorize('PROVIDER'),
  validate({ params: bookingIdParamSchema }),
  asyncHandler(controller.accept),
);
router.post(
  '/:id/start',
  authorize('PROVIDER'),
  validate({ params: bookingIdParamSchema }),
  asyncHandler(controller.start),
);
router.post(
  '/:id/complete',
  authorize('PROVIDER'),
  validate({ params: bookingIdParamSchema }),
  asyncHandler(controller.complete),
);

router.post(
  '/:id/cancel',
  authorize('CUSTOMER'),
  validate({ params: bookingIdParamSchema }),
  asyncHandler(controller.cancel),
);

export default router;
