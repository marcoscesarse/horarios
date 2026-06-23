import { Router } from 'express';
import { createSubject, getSubjectsBySemester, deleteSubject } from '../controllers/subjectController.js';

const router = Router();

router.post('/', createSubject);
router.get('/', getSubjectsBySemester);
router.delete('/:id', deleteSubject);

export default router;