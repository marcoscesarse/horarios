import { Teacher, TeacherPreference, SemesterSubject, CourseSubject, Course, Subject } from '../models/index.js';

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
    const { token } = req.params;

    // 1. Busca o professor e traz tanto as preferências gerais quanto as DISCIPLINAS que ele já marcou antes
    const teacher = await Teacher.findOne({
      where: { access_token: token },
      include: [
        { model: TeacherPreference },
        { 
          model: Subject, 
          as: 'PreferredSubjects', // 💡 Usa o codinome correto da relação do seu banco
          attributes: ['id'] // Só precisamos do ID para marcar o checkbox no front
        }
      ]
    });

    if (!teacher) {
      return res.status(404).json({ error: 'Professor não encontrado ou link inválido.' });
    }

    const semesterId = teacher.SemesterId;

    // 2. Busca todas as ofertas ativas na matriz da instituição para este período
    const activeOffers = await SemesterSubject.findAll({
      where: { SemesterId: semesterId },
      include: [
        {
          model: CourseSubject,
          required: true,
          include: [
            { model: Course, attributes: ['name'] },
            { model: Subject, attributes: ['nome', 'codigo'], required: true }
          ]
        }
      ]
    });

    // 3. Formata a lista de disciplinas disponíveis
    const availableSubjects = activeOffers.map(offer => ({
      id: offer.CourseSubject.id,             // ID do vínculo da matriz
      name: offer.CourseSubject.Subject.nome,   
      code: offer.CourseSubject.Subject.codigo, 
      workloadTempos: offer.CourseSubject.carga_tempos,
      periodoLetivo: offer.CourseSubject.periodo_letivo,
      courseName: offer.CourseSubject.Course.name 
    }));

    // 4. Mapeia quais itens da MATRIZ batem com as disciplinas puras que o professor escolheu
    // Como o front marca os checkboxes usando o ID de CourseSubject, precisamos traduzir os IDs puros salvos de volta para IDs da matriz
    const pureChosenIds = teacher.PreferredSubjects ? teacher.PreferredSubjects.map(s => s.id) : [];
    
    const matchingMatrixItems = await CourseSubject.findAll({
      where: {
        SubjectId: pureChosenIds,
        CourseId: activeOffers.map(o => o.CourseSubject.CourseId) // Apenas nos cursos ofertados neste semestre
      },
      attributes: ['id']
    });

    const chosenSubjectIds = matchingMatrixItems.map(item => item.id);

    // 5. Devolve o JSON estruturado para o Front-end
    return res.status(200).json({
      id: teacher.id,
      name: teacher.name,
      email: teacher.email,
      preferences: teacher.TeacherPreference,
      availableSubjects, 
      chosenSubjectIds // 💡 Agora vai preenchido e convertido corretamente com os dados do banco!
    });

  } catch (error) {
    console.error('Erro ao buscar perfil público do professor:', error);
    return res.status(500).json({ error: 'Erro interno ao carregar o formulário.' });
  }
};

// POST /api/teachers/public/prof/:token/preferences (Público - Professor)
export const updateTeacherPreferences = async (req, res) => {
  try {
    const { token } = req.params;
    const { dias, agendas_max, subjectIds } = req.body; 

    // 1. Localiza o professor dono do token
    const teacher = await Teacher.findOne({ where: { access_token: token } });
    if (!teacher) {
      return res.status(404).json({ error: 'Professor não encontrado.' });
    }

    // 2. Atualiza ou cria as preferências gerais
    const [preference] = await TeacherPreference.findOrCreate({
      where: { TeacherId: teacher.id },
      defaults: { dias, aulas_max: agendas_max }
    });
    await preference.update({ dias, aulas_max: agendas_max });

    // 3. SALVAMENTO MANUAL NA TABELA INTERMEDIÁRIA (Sem métodos mágicos)
    if (subjectIds && Array.isArray(subjectIds)) {
      // A. Traduz os IDs da matriz para IDs de disciplinas puras reais
      const matrixItems = await CourseSubject.findAll({ 
        where: { id: subjectIds },
        attributes: ['SubjectId']
      });
      
      // Remove duplicatas caso o professor tenha marcado a mesma matéria em períodos/cursos diferentes
      const pureSubjectIds = [...new Set(matrixItems.map(item => item.SubjectId))];

      // B. Salva usando o método mágico correto baseado no log do seu banco: "PreferredSubjects"
      if (typeof teacher.setPreferredSubjects === 'function') {
        await teacher.setPreferredSubjects(pureSubjectIds);
      } else {
        // Caso o Sequelize tenha gerado no singular por conta das configurações:
        await teacher.setPreferredSubject(pureSubjectIds);
      }
    }
    // 4. Atualiza a flag de configuração no professor
    await teacher.update({
      is_configured: true
    });
    return res.status(200).json({ message: 'Preferências salvas com sucesso!' });
  } catch (error) {
    console.error('Erro ao salvar preferências do professor:', error);
    return res.status(500).json({ error: 'Erro interno ao salvar os dados.' });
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