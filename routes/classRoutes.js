import { Router } from 'express';
import { createClass, getClassesBySemester, deleteClass } from '../controllers/classController.js';

const router = Router();

router.post('/', createClass);
router.get('/', getClassesBySemester);
router.delete('/:id', deleteClass);

export default router;