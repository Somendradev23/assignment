import { Router } from 'express';
import authRoutes from './auth.routes';
import serviceAreaRoutes from './serviceArea.routes';
import bookingRoutes from './booking.routes';

const router = Router();

router.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

router.use('/auth', authRoutes);
router.use('/service-areas', serviceAreaRoutes);
router.use('/bookings', bookingRoutes);

export default router;
