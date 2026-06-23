import express from 'express';
import { Teacher, TeacherPreference, Subject } from '../models/index.js';

const router = express.Router();

// =========================================================================
// ROTA DO COORDENADOR (Privada/Protegida)
// =========================================================================

// Criar um novo professor e gerar automaticamente o token único de acesso
router.post('/', async (req, res) => {
  try {
    const { name, email, SemesterId } = req.body;
    
    // O model do Teacher já gera o token em binário/hex por padrão no hook init
    const newTeacher = await Teacher.create({ name, email, SemesterId });
    
    res.status(201).json(newTeacher);
  } catch (error) {
    res.status(500).json({ error: 'Erro ao cadastrar professor.' });
  }
});

// =========================================================================
// ROTAS PÚBLICAS DO PROFESSOR (Autenticação via Link/Token)
// =========================================================================

// Middleware para validar o token na URL da rota pública do professor
const validateTeacherToken = async (req, res, next) => {
  const { token } = req.params;
  try {
    const teacher = await Teacher.findOne({ 
      where: { access_token: token },
      include: [
        { model: TeacherPreference },
        { model: Subject, as: 'PreferredSubjects' }
      ]
    });

    if (!teacher) {
      return res.status(404).json({ error: 'Link de acesso inválido ou expirado.' });
    }

    req.teacher = teacher; // Injeta o professor validado na requisição
    next();
  } catch (error) {
    res.status(500).json({ error: 'Erro ao validar acesso do professor.' });
  }
};

// GET /api/teachers/public/prof/:token
// Retorna os dados do professor e o que ele já preencheu de preferência
router.get('/public/prof/:token', validateTeacherToken, (req, res) => {
  res.json(req.teacher);
});

// POST /api/teachers/public/prof/:token/preferences
// Salva/Atualiza o questionário de preferências que o professor respondeu
router.post('/public/prof/:token/preferences', validateTeacherToken, async (req, res) => {
  try {
    const { dias, aulas_max, preferredSubjectIds } = req.body;

    // 1. Atualiza ou cria as restrições de dias e carga horária máxima
    // Como a relação é 1:1 com Teacher, usamos o padrão upsert ou findOrCreate do Sequelize
    const [preference] = await TeacherPreference.findOrCreate({
      where: { TeacherId: req.teacher.id }
    });
    
    await preference.update({ dias, aulas_max });

    // 2. Atualiza os relacionamentos M:N de matérias de preferência usando o mixin automático do Sequelize
    if (preferredSubjectIds && Array.isArray(preferredSubjectIds)) {
      await req.teacher.setPreferredSubjects(preferredSubjectIds);
    }

    res.json({ message: 'Preferências salvas com sucesso!' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Erro ao salvar preferências.' });
  }
});

export default router;