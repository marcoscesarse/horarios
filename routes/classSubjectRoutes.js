import { Router } from 'express';
import { setClassSubjects, getClassSubjects } from '../controllers/classSubjectController.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';

const router = Router();
router.use(authenticateToken);

router.post('/:classId/subjects', setClassSubjects);
router.get('/:classId/subjects', getClassSubjects);

export default router;