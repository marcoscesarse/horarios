import { Router } from 'express';
import { 
  createCourse, 
  getCourses, 
  addSubjectToCourseMatrix, 
  getCourseMatrix,
  removeSubjectFromCourseMatrix ,
  editSubjectFromCourseMatrix
} from '../controllers/courseController.js';

const router = Router();

// Rotas puras do Curso
router.post('/', createCourse);
router.get('/', getCourses);

// Rotas da Matriz Curricular (Aninhadas por Curso)
router.get('/:courseId/matrix', getCourseMatrix);
router.post('/:courseId/matrix', addSubjectToCourseMatrix);
router.delete('/:courseId/matrix/:subjectId', removeSubjectFromCourseMatrix);
router.put('/:id/matrix',editSubjectFromCourseMatrix);
export default router;