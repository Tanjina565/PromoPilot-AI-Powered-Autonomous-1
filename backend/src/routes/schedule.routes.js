import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { approveSchedule, createSchedule, deleteSchedule, listSchedules, retrySchedule, updateSchedule } from '../controllers/schedule.controller.js';

const router = Router();
router.use(authenticate);
router.post('/', createSchedule);
router.get('/', listSchedules);
router.patch('/:id/approve', approveSchedule);
router.patch('/:id/retry', retrySchedule);
router.patch('/:id', updateSchedule);
router.post('/:id/retry', retrySchedule);
router.delete('/:id', deleteSchedule);
export default router;
