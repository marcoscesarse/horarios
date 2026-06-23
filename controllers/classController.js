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
    const { name, code, turno, SemesterId } = req.body;

    if (!name || !code || !turno || !SemesterId) {
      return res.status(400).json({ error: 'Todos os campos são obrigatórios (Nome, Código, Turno e Semestre).' });
    }

    // Traduz o turno enviado (Ex: "Noite" vira "noturno")
    const dbTurno = frontToBackTurno[turno];
    if (!dbTurno) {
      return res.status(400).json({ error: 'Turno inválido recebido.' });
    }

    const newClass = await Class.create({
      name,
      codigo: code,
      turno: dbTurno, // Passa o valor aceito pelo ENUM do banco
      SemesterId
    });

    return res.status(201).json(newClass);
  } catch (error) {
    console.error('Erro ao criar turma:', error);
    return res.status(500).json({ error: 'Erro interno ao salvar turma.' });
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
      attributes: ['id', 'name', 'codigo', 'turno', 'SemesterId'], 
      order: [['name', 'ASC']]
    });

    // Mapeia e traduz perfeitamente de volta para o padrão esperado pelo Front-end
    const formattedClasses = classes.map(c => ({
      id: c.id,
      name: c.name,
      code: c.codigo, // Agora o c.codigo existirá e preencherá o code na grid!
      turno: backToFrontTurno[c.turno] || c.turno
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