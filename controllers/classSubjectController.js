import { Class, Subject } from '../models/index.js';

// 1. Vincular disciplinas a uma turma (Define a matriz do semestre para aquela turma)
export const setClassSubjects = async (req, res) => {
  try {
    const { classId } = req.params;
    const { subjectIds } = req.body; // Array de IDs de disciplinas [id1, id2, ...]

    const classItem = await Class.findByPk(classId);
    if (!classItem) {
      return res.status(404).json({ error: 'Turma não encontrada.' });
    }

    // Se o seu modelo Class tiver o mixin n:m configurado (ex: Class.belongsToMany(Subject))
    // podemos usar: await classItem.setSubjects(subjectIds);
    // Caso use chave estrangeira direta ou precise salvar de forma customizada, adaptamos aqui.
    if (typeof classItem.setSubjects === 'function') {
      await classItem.setSubjects(subjectIds);
    } else {
      // Fallback caso queira tratar uma tabela associativa manual ou precise injetar
      // Vamos assumir que a associação N:M está configurada no seu models/index.js
      await classItem.setSubjects(subjectIds);
    }

    return res.status(200).json({ message: 'Matriz curricular atualizada com sucesso!' });
  } catch (error) {
    console.error('Erro ao vincular disciplinas à turma:', error);
    return res.status(500).json({ error: 'Erro interno ao salvar matriz curricular.' });
  }
};

// 2. Listar disciplinas vinculadas a uma turma específica
export const getClassSubjects = async (req, res) => {
  try {
    const { classId } = req.params;

    const classItem = await Class.findByPk(classId, {
      include: [{
        model: Subject,
        as: 'Subjects', // Ajuste o alias se configurou diferente no index.js
        through: { attributes: [] } // Oculta dados da tabela de junção
      }]
    });

    if (!classItem) {
      return res.status(404).json({ error: 'Turma não encontrada.' });
    }

    // Formata o retorno para o padrão amigável do front
    const formattedSubjects = (classItem.Subjects || []).map(s => ({
      id: s.id,
      name: s.nome,
      code: s.codigo,
      workloadTempos: s.carga_tempos
    }));

    return res.status(200).json(formattedSubjects);
  } catch (error) {
    console.error('Erro ao buscar disciplinas da turma:', error);
    return res.status(500).json({ error: 'Erro ao buscar matriz curricular.' });
  }
};