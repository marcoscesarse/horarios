import { Subject } from '../models/index.js';

// 1. Criar uma nova disciplina
export const createSubject = async (req, res) => {
  try {
    // O front envia: name, code, workload, SemesterId
    const { name, code, workload, SemesterId } = req.body;

    if (!name || !code || !workload || !SemesterId) {
      return res.status(400).json({ error: 'Todos os campos são obrigatórios (Nome, Código, Carga Horária e Semestre).' });
    }

    // Mapeamos para o formato que o seu Model Subject.js espera (nome, codigo, carga_tempos)
    const newSubject = await Subject.create({ 
      nome: name, 
      codigo: code, 
      carga_tempos: parseInt(workload), 
      SemesterId 
    });
    
    return res.status(201).json(newSubject);
  } catch (error) {
    console.error('Erro ao criar disciplina:', error);
    return res.status(500).json({ error: 'Erro interno ao salvar disciplina.' });
  }
};

// 2. Listar todas as disciplinas de um semestre específico
export const getSubjectsBySemester = async (req, res) => {
  try {
    const { semesterId } = req.query;
    const whereClause = semesterId ? { SemesterId: semesterId } : {};

    const subjects = await Subject.findAll({
      where: whereClause,
      order: [['nome', 'ASC']]
    });

    const formattedSubjects = subjects.map(subject => {
      const tempos = subject.carga_tempos;
      
      // Mapeamento reverso descritivo das horas baseado nos tempos comuns
      let horasDesc = `${tempos * 15}h`;
      if (tempos === 4) horasDesc = "60h ou 80h";
      if (tempos === 5) horasDesc = "75h ou 100h";

      return {
        id: subject.id,
        name: subject.nome,
        code: subject.codigo,
        workloadTempos: tempos,
        workloadHoras: horasDesc
      };
    });

    return res.status(200).json(formattedSubjects);
  } catch (error) {
    console.error('Erro ao buscar disciplinas:', error);
    return res.status(500).json({ error: 'Erro interno ao buscar disciplinas.' });
  }
};

// 3. Excluir uma disciplina
export const deleteSubject = async (req, res) => {
  try {
    const { id } = req.params;
    const subject = await Subject.findByPk(id);

    if (!subject) {
      return res.status(404).json({ error: 'Disciplina não encontrada.' });
    }

    await subject.destroy();
    return res.status(200).json({ message: 'Disciplina excluída com sucesso.' });
  } catch (error) {
    console.error('Erro ao excluir disciplina:', error);
    return res.status(500).json({ error: 'Erro ao excluir disciplina.' });
  }
};