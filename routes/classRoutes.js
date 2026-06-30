import { Router } from 'express';
import { createClass, getClassesBySemester, deleteClass } from '../controllers/classController.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(authenticateToken);

router.post('/', createClass);
router.get('/', getClassesBySemester);
router.delete('/:id', deleteClass);

export default router;