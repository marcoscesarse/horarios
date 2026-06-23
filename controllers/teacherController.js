import { Teacher, TeacherPreference } from '../models/index.js';

// POST /api/teachers (Privado - Coordenador)
export const createTeacher = async (req, res) => {
  try {
    const { name, email, SemesterId } = req.body;
    
    if (!name || !email) {
      return res.status(400).json({ error: 'Nome e e-mail são obrigatórios.' });
    }

    const newTeacher = await Teacher.create({ name, email, SemesterId });
    return res.status(201).json(newTeacher);
  } catch (error) {
    console.error('Erro ao cadastrar professor:', error);
    return res.status(500).json({ error: 'Erro ao cadastrar professor.' });
  }
};

// GET /api/teachers (Privado - Coordenador) - Útil para a listagem do seu painel!
export const getTeachers = async (req, res) => {
  try {
    const teachers = await Teacher.findAll({ order: [['name', 'ASC']] });
    return res.status(200).json(teachers);
  } catch (error) {
    console.error('Erro ao buscar professores:', error);
    return res.status(500).json({ error: 'Erro ao buscar professores.' });
  }
};

// GET /api/teachers/public/prof/:token (Público - Professor)
export const getPublicTeacherProfile = (req, res) => {
  // O professor já foi injetado na requisição pelo middleware de validação
  return res.json(req.teacher);
};

// POST /api/teachers/public/prof/:token/preferences (Público - Professor)
export const updateTeacherPreferences = async (req, res) => {
  try {
    const { dias, aulas_max, preferredSubjectIds } = req.body;

    // 1. Atualiza ou cria as restrições de dias e carga horária máxima
    const [preference] = await TeacherPreference.findOrCreate({
      where: { TeacherId: req.teacher.id }
    });
    
    await preference.update({ dias, aulas_max });

    // 2. Atualiza os relacionamentos M:N de matérias de preferência
    if (preferredSubjectIds && Array.isArray(preferredSubjectIds)) {
      await req.teacher.setPreferredSubjects(preferredSubjectIds);
    }

    return res.json({ message: 'Preferências salvas com sucesso!' });
  } catch (error) {
    console.error('Erro ao salvar preferências:', error);
    return res.status(500).json({ error: 'Erro ao salvar preferências.' });
  }
};
// PUT /api/teachers/:id (Privado - Coordenador)
export const updateTeacher = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email } = req.body;

    // Busca o professor pelo ID
    const teacher = await Teacher.findByPk(id);

    if (!teacher) {
      return res.status(404).json({ error: 'Professor não encontrado.' });
    }

    // Atualiza apenas os campos enviados
    await teacher.update({ name, email });

    return res.status(200).json(teacher);
  } catch (error) {
    console.error('Erro ao atualizar professor:', error);
    if (error.name === 'SequelizeValidationError') {
      return res.status(400).json({ error: 'E-mail inválido ou dados mal formatados.' });
    }
    return res.status(500).json({ error: 'Erro ao atualizar dados do professor.' });
  }
};

// DELETE /api/teachers/:id (Privado - Coordenador)
export const deleteTeacher = async (req, res) => {
  try {
    const { id } = req.params;

    const teacher = await Teacher.findByPk(id);

    if (!teacher) {
      return res.status(404).json({ error: 'Professor não encontrado.' });
    }

    // Deleta o registro do banco local
    await teacher.destroy();

    return res.status(200).json({ message: 'Professor excluído com sucesso.' });
  } catch (error) {
    console.error('Erro ao excluir professor:', error);
    return res.status(500).json({ error: 'Erro ao excluir professor do sistema.' });
  }
};