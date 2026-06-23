import { Router } from 'express';
import { deleteGlobalSubject, updateGlobalSubject, createGlobalSubject, getGlobalSubjects } from '../controllers/subjectController.js';

const router = Router();

router.post('/', createGlobalSubject);
router.get('/', getGlobalSubjects);
router.delete('/:id', deleteGlobalSubject);
router.put('/:id',updateGlobalSubject);

export default router;