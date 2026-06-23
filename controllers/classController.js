import { Class } from '../models/index.js';

// Mapeamento de amigável (Front) para o ENUM do banco (Back)
const frontToBackTurno = {
  'Manhã': 'matutino',
  'Tarde': 'vespertino',
  'Noite': 'noturno'
};

// Mapeamento do banco (Back) de volta para o formato amigável (Front)
const backToFrontTurno = {
  'matutino': 'Manhã',
  'vespertino': 'Tarde',
  'noturno': 'Noite'
};

// 1. Criar uma nova turma
export const createClass = async (req, res) => {
  try {
    // Adicionamos CourseId e periodo_letivo na desestruturação do body
    const { name, code, turno, SemesterId, CourseId, periodo_letivo } = req.body;

    if (!name || !code || !turno || !SemesterId || !CourseId || !periodo_letivo) {
      return res.status(400).json({ error: 'Todos os campos, incluindo Curso e Período, são obrigatórios.' });
    }

    const newClass = await Class.create({
      name,
      codigo: code, // Bate com o campo mapeado no seu banco
      turno,
      SemesterId,
      CourseId,         // Vincule o Curso base
      periodo_letivo: parseInt(periodo_letivo) // Garante que é um número (Ex: 1)
    });

    return res.status(201).json(newClass);
  } catch (error) {
    console.error('Erro ao criar turma:', error);
    return res.status(500).json({ error: 'Erro interno ao criar turma.' });
  }
};

// 2. Listar todas as turmas de um semestre
export const getClassesBySemester = async (req, res) => {
  try {
    const { semesterId } = req.query;
    const whereClause = semesterId ? { SemesterId: semesterId } : {};

    const classes = await Class.findAll({
      where: whereClause,
      // Força o Sequelize a trazer todas as colunas necessárias, incluindo o 'codigo'
      attributes: ['id', 'name', 'codigo', 'turno', 'SemesterId', 'periodo_letivo'], 
      include: [
        {
          association: 'Course', // Ou apenas: model: Course (dependendo de como declarou no index.js dos models)
          attributes: ['id', 'name', 'codigo']
        }
      ],
      order: [['name', 'ASC']]
    });

    // Mapeia e traduz perfeitamente de volta para o padrão esperado pelo Front-end
    const formattedClasses = classes.map(c => ({
      id: c.id,
      name: c.name,
      code: c.codigo, // Agora o c.codigo existirá e preencherá o code na grid!
      turno: backToFrontTurno[c.turno] || c.turno,
      periodo_letivo: c.periodo_letivo,
      Course: c.Course
    }));

    return res.status(200).json(formattedClasses);
  } catch (error) {
    console.error('Erro ao buscar turmas:', error);
    return res.status(500).json({ error: 'Erro interno ao buscar turmas.' });
  }
};

// 3. Deletar turma
export const deleteClass = async (req, res) => {
  try {
    const { id } = req.params;
    const classItem = await Class.findByPk(id);

    if (!classItem) {
      return res.status(404).json({ error: 'Turma não encontrada.' });
    }

    await classItem.destroy();
    return res.status(200).json({ message: 'Turma excluída com sucesso.' });
  } catch (error) {
    console.error('Erro ao excluir turma:', error);
    return res.status(500).json({ error: 'Erro ao excluir turma.' });
  }
};

