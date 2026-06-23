import express from 'express';
import { Semester, Class, Subject } from '../models/index.js';
import { getSemesterById, getSemesters } from '../controllers/semesterController.js';

const router = express.Router();

router.get('/', getSemesters);
router.get('/:id', getSemesterById);

// Criar novo Semestre letivo (Ex: 2026.2)
router.post('/', async (req, res) => {
  try {
    const semester = await Semester.create(req.body);
    res.status(201).json(semester);
  } catch (error) {
    res.status(500).json({ error: 'Erro ao criar semestre.' });
  }
});

// Adicionar uma Turma a um Semestre específico
router.post('/:semesterId/classes', async (req, res) => {
  try {
    const { name, turno } = req.body;
    const newClass = await Class.create({
      name,
      turno,
      SemesterId: req.params.semesterId
    });
    res.status(201).json(newClass);
  } catch (error) {
    res.status(500).json({ error: 'Erro ao criar turma.' });
  }
});

// Adicionar uma Disciplina a um Semestre específico (Com suporte a dia fixo e divisão)
router.post('/:semesterId/subjects', async (req, res) => {
  try {
    const { nome, carga_tempos, dia_obrigatorio, pode_dividir, classIds } = req.body;
    
    const subject = await Subject.create({
      nome,
      carga_tempos,
      dia_obrigatorio,
      pode_dividir,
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