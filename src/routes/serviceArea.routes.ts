import { Router } from 'express';
import * as controller from '../controllers/serviceArea.controller';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import { authenticate, authorize } from '../middleware/auth';
import {
  assignProviderSchema,
  createServiceAreaSchema,
  serviceAreaIdParamSchema,
} from '../validators/serviceArea.validator';

const router = Router();

router.use(authenticate, authorize('ADMIN'));

router.post('/', validate({ body: createServiceAreaSchema }), asyncHandler(controller.create));
router.get('/', asyncHandler(controller.list));
router.post(
  '/:id/providers',
  validate({ params: serviceAreaIdParamSchema, body: assignProviderSchema }),
  asyncHandler(controller.assignProvider),
);

export default router;
