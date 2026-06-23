import { Router } from 'express';
import { generateSchedule, getScheduleBySemester } from '../controllers/scheduleController.js';

const router = Router();

router.get('/semester/:semesterId', getScheduleBySemester);
router.post('/generate/:semesterId', generateSchedule);

export default router;