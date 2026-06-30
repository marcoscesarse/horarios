import { Router } from 'express';
import { Teacher, TeacherPreference, Subject } from '../models/index.js';
import { 
  createTeacher, 
  getTeachers, 
  getPublicTeacherProfile, 
  updateTeacherPreferences,
  updateTeacher, deleteTeacher,
  getTeacherBySemester, 
  savePublicTeacherPreferences
} from '../controllers/teacherController.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';

const router = Router();

// =========================================================================
// MIDDLEWARE DE VALIDAÇÃO (Local para escopo público)
// =========================================================================
const validateTeacherToken = async (req, res, next) => {
  const { token } = req.params;
  try {
    const teacher = await Teacher.findOne({ 
      where: { access_token: token },
      include: [
        { model: TeacherPreference },
        // Colocamos o 'as' de volta aqui para satisfazer a associação do banco
        { model: Subject, as: 'PreferredSubjects' } 
      ]
    });

    if (!teacher) {
      return res.status(404).json({ error: 'Link de acesso inválido ou expirado.' });
    }

    req.teacher = teacher; // Injeta o professor verificado no objeto req
    next();
  } catch (error) {
    console.error('Erro no middleware de token:', error);
    return res.status(500).json({ error: 'Erro ao validar acesso do professor.' });
  }
};

// =========================================================================
// ROTAS DO COORDENADOR (Privadas)
// =========================================================================
router.post('/',authenticateToken ,createTeacher);
router.get('/',authenticateToken, getTeachers); // Adicionado para alimentar a tabela do seu Front!
router.get('/semester/:semesterId',authenticateToken, getTeacherBySemester); // Adicionado para alimentar a tabela do seu Front!
router.put('/:id',authenticateToken, updateTeacher);    // 💡 Nova rota de edição por ID
router.delete('/:id',authenticateToken, deleteTeacher); // 💡 Nova rota de exclusão por ID

// =========================================================================
// ROTAS DO PROFESSOR (Públicas via Token)
// =========================================================================
router.get('/public/prof/:token', validateTeacherToken, getPublicTeacherProfile);
router.post('/public/prof/:token/preferences', validateTeacherToken, updateTeacherPreferences);

export default router;