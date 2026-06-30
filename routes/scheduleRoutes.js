import { Router } from 'express';
import { generateSchedule, getScheduleBySemester ,updateSlots } from '../controllers/scheduleController.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';
import { sendEmailToTeacher } from '../controllers/scheduleEmailController.js';

const router = Router();

router.use(authenticateToken);

router.get('/semester/:semesterId', getScheduleBySemester);
router.post('/generate/:semesterId', generateSchedule);
router.put('/slots/:id',updateSlots);
router.post('/send-email',sendEmailToTeacher);

export default router;