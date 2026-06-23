import { Teacher, TeacherPreference , Subject} from '../models/index.js';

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
    const teachers = await Teacher.findAll({
       order: [['name', 'ASC']] 
      });
    return res.status(200).json(teachers);
  } catch (error) {
    console.error('Erro ao buscar professores:', error);
    return res.status(500).json({ error: 'Erro ao buscar professores.' });
  }
};

export const getTeacherBySemester = async (req, res) => {
  try {
    const teachers = await Teacher.findAll({
      where: { SemesterId: req.params.semesterId },
      include: [{
        model: TeacherPreference,
        attributes: ['id', 'dias', 'aulas_max'] // Traz apenas o necessário para validar a existência
      }],
      order: [['name', 'ASC']]
    });
    return res.status(200).json(teachers);
  } catch (error) {
    console.error('Erro ao buscar professores:', error);
    return res.status(500).json({ error: 'Erro ao buscar professores.' });
  }
}

// GET /api/teachers/public/prof/:token (Público - Professor)
export const getPublicTeacherProfile = async (req, res) => {
  try {
    const teacher = req.teacher; 

    // Busca todas as disciplinas do mesmo semestre para listagem
    const allSemesterSubjects = await Subject.findAll({
      where: { SemesterId: teacher.SemesterId },
      order: [['nome', 'ASC']]
    });

    return res.status(200).json({
      id: teacher.id,
      name: teacher.name,
      email: teacher.email,
      preferences: teacher.TeacherPreference,
      // Mudamos de .Subjects para .PreferredSubjects para bater com o alias!
      chosenSubjectIds: (teacher.PreferredSubjects || []).map(s => s.id), 
      availableSubjects: allSemesterSubjects.map(s => ({
        id: s.id,
        name: s.nome,
        code: s.codigo,
        workloadTempos: s.carga_tempos
      }))
    });
  } catch (error) {
    console.error('Erro ao montar perfil público:', error);
    return res.status(500).json({ error: 'Erro interno ao carregar dados.' });
  }
};

// POST /api/teachers/public/prof/:token/preferences (Público - Professor)
export const updateTeacherPreferences = async (req, res) => {
  try {
    const teacher = req.teacher; // Injetado pelo middleware
    const { dias, agendas_max, subjectIds } = req.body;

    // Busca ou cria a preferência do professor
    const [preference] = await TeacherPreference.findOrCreate({
      where: { TeacherId: teacher.id }
    });

    // Atualiza guardando o limite de dias no campo do banco
    await preference.update({
      dias,
      aulas_max: agendas_max // O número de dias (ex: 4) será salvo com sucesso aqui
    });

    // Atualiza as disciplinas favoritas via método mágico do alias
    if (subjectIds) {
      await teacher.setPreferredSubjects(subjectIds); // Note: Ajuste para o método set do seu alias se necessário (ex: setPreferredSubjects)
    }

    return res.status(200).json({ message: 'Preferências salvas com sucesso!' });
  } catch (error) {
    console.error('Erro ao salvar preferências:', error);
    return res.status(500).json({ error: 'Erro interno ao salvar.' });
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

export const savePublicTeacherPreferences = async (req, res) => {
  try {
    const { token } = req.params;
    const { dias, agendas_max, subjectIds } = req.body; // Recebe os IDs das disciplinas escolhidas

    const teacher = await Teacher.findOne({ where: { access_token: token } });
    if (!teacher) return res.status(404).json({ error: 'Professor não encontrado.' });

    // Salva ou atualiza a tabela de preferências físicas (Dias e Horários Max)
    const [preference] = await TeacherPreference.findOrCreate({
      where: { TeacherId: teacher.id }
    });
    await preference.update({ dias, aulas_max: agendas_max });

    // Salva o vínculo das disciplinas na tabela Muitos-para-Muitos
    if (subjectIds && Array.isArray(subjectIds)) {
      await teacher.setSubjects(subjectIds); // Método mágico do Sequelize
    }

    return res.status(200).json({ message: 'Preferências salvas com sucesso!' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao salvar preferências.' });
  }
};