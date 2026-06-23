import { Router } from 'express';
import { setClassSubjects, getClassSubjects } from '../controllers/classSubjectController.js';

const router = Router();

router.post('/:classId/subjects', setClassSubjects);
router.get('/:classId/subjects', getClassSubjects);

export default router;