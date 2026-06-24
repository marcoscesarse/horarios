import { Router } from 'express';
import { generateSchedule, getScheduleBySemester ,updateSlots } from '../controllers/scheduleController.js';

const router = Router();

router.get('/semester/:semesterId', getScheduleBySemester);
router.post('/generate/:semesterId', generateSchedule);
router.put('/slots/:id',updateSlots);

export default router;