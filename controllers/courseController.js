import { Course, Subject, CourseSubject } from '../models/index.js';

// =========================================================================
// OPERAÇÕES DE CURSO
// =========================================================================

// Criar um novo curso
export const createCourse = async (req, res) => {
  try {
    const { name, codigo } = req.body;
    if (!name || !codigo) {
      return res.status(400).json({ error: 'Nome e código são obrigatórios.' });
    }

    const course = await Course.create({ name, codigo });
    return res.status(201).json(course);
  } catch (error) {
    console.error(error);
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(400).json({ error: 'Já existe um curso com este código.' });
    }
    return res.status(500).json({ error: 'Erro ao criar curso.' });
  }
};

// Listar todos os cursos
export const getCourses = async (req, res) => {
  try {
    const courses = await Course.findAll({ order: [['name', 'ASC']] });
    return res.status(200).json(courses);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao buscar cursos.' });
  }
};

// =========================================================================
// OPERAÇÕES DA MATRIZ CURRICULAR (CourseSubject)
// =========================================================================

// Adicionar ou atualizar uma disciplina na matriz do curso
export const addSubjectToCourseMatrix = async (req, res) => {
  try {
    const { courseId } = req.params;
    const { subjectId, carga_tempos, dia_obrigatorio, pode_dividir, periodo_letivo, is_exclusiva, tempo_inicio } = req.body;

    if (!subjectId || !carga_tempos || !periodo_letivo) {
      return res.status(400).json({ error: 'Disciplina, carga de tempos e período letivo são obrigatórios.' });
    }

    // Procura se já existe esse vínculo na matriz
    const [matrixItem, created] = await CourseSubject.findOrCreate({
      where: { CourseId: courseId, SubjectId: subjectId },
      defaults: { carga_tempos, dia_obrigatorio, pode_dividir, periodo_letivo,is_exclusiva, tempo_inicio }
    });

    // Se já existia, atualiza com os novos dados de carga/dia
    if (!created) {
      await matrixItem.update({ carga_tempos, dia_obrigatorio, pode_dividir, periodo_letivo, is_exclusiva, tempo_inicio});
    }

    return res.status(200).json({ message: 'Matriz do curso atualizada com sucesso!', data: matrixItem });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao atualizar matriz do curso.' });
  }
};

// Buscar a matriz curricular completa de um curso
export const getCourseMatrix = async (req, res) => {
  try {
    const { courseId } = req.params;

    const courseWithSubjects = await Course.findByPk(courseId, {
      include: [{
        model: Subject,
        through: {
          attributes: ['id', 'carga_tempos', 'dia_obrigatorio', 'pode_dividir', 'periodo_letivo','tempo_inicio', 'is_exclusiva']
        }
      }],
      order: [[Subject, CourseSubject, 'periodo_letivo', 'ASC']]
    });

    if (!courseWithSubjects) {
      return res.status(404).json({ error: 'Curso não encontrado.' });
    }

    return res.status(200).json(courseWithSubjects.Subjects || []);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao buscar matriz do curso.' });
  }
};

// Remover uma disciplina da matriz do curso
export const removeSubjectFromCourseMatrix = async (req, res) => {
  try {
    const { courseId, subjectId } = req.params;
    
    await CourseSubject.destroy({
      where: { CourseId: courseId, SubjectId: subjectId }
    });

    return res.status(200).json({ message: 'Disciplina removida da matriz do curso com sucesso.' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao remover disciplina da matriz.' });
  }
};

export const editSubjectFromCourseMatrix = async (req, res) => {
  try {
    const { id } = req.params;
    
    const {carga_tempos, dia_obrigatorio, pode_dividir, periodo_letivo, is_exclusiva, tempo_inicio } = req.body;

    const cs = await CourseSubject.findByPk(id);
    if (!cs){
      response.status(404).json({error : "Slot não encontrado"});
    }
    await cs.update({ carga_tempos, dia_obrigatorio, pode_dividir, periodo_letivo, is_exclusiva, tempo_inicio})

    return res.status(200).json(cs);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao atualizar disciplina da matriz.' });
  }
}