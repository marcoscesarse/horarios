import { Router } from 'express';
import { deleteGlobalSubject, updateGlobalSubject, createGlobalSubject, getGlobalSubjects } from '../controllers/subjectController.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';

const router = Router();
router.use(authenticateToken);

router.post('/', createGlobalSubject);
router.get('/', getGlobalSubjects);
router.delete('/:id', deleteGlobalSubject);
router.put('/:id',updateGlobalSubject);

export default router;