import express from 'express';
import { Semester, Class, Subject } from '../models/index.js';
import { addClassToSemester, createSemester, getSemesterById, getSemesters, getSubjectsOfferStatus , toggleSubjectOffer} from '../controllers/semesterController.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';


const router = express.Router();

router.use(authenticateToken);

router.get('/subjects-offer', getSubjectsOfferStatus);
router.post('/toggle-offer', toggleSubjectOffer);
router.get('/', getSemesters);
router.get('/:id', getSemesterById);



// Criar novo Semestre letivo (Ex: 2026.2)
router.post('/', createSemester);

// Adicionar uma Turma a um Semestre específico
router.post('/:semesterId/classes', addClassToSemester);

// Adicionar uma Disciplina a um Semestre específico (Com suporte a dia fixo e divisão)
router.post('/:semesterId/subjects', async (req, res) => {
  try {
    const { nome, carga_tempos, dia_obrigatorio, pode_dividir, classIds,is_exclusiva, tempo_inicio } = req.body;
    
    const subject = await Subject.create({
      nome,
      carga_tempos,
      dia_obrigatorio,
      pode_dividir,
      is_exclusiva,
      tempo_inicio,
      SemesterId: req.params.semesterId
    });

    // Se o coordenador selecionou quais turmas oferecem essa disciplina, criamos os vínculos M:N
    if (classIds && classIds.length > 0) {
      await subject.addClasses(classIds);
    }

    res.status(201).json(subject);
  } catch (error) {
    res.status(500).json({ error: 'Erro ao salvar disciplina.' });
  }
});


export default router;