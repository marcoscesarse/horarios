import Account from '../models/Account.js';
import { Subject } from '../models/index.js';

// Atualizar uma disciplina global
export const updateGlobalSubject = async (req, res) => {
  try {
    const { id } = req.params;
    const { nome, codigo } = req.body;

    if (!nome || !codigo) {
      return res.status(400).json({ error: 'Nome e código são obrigatórios.' });
    }

    const subject = await Subject.findByPk(id);
    if (!subject) {
      return res.status(404).json({ error: 'Disciplina não encontrada.' });
    }

    await subject.update({ nome, codigo });
    return res.status(200).json(subject);
  } catch (error) {
    console.error(error);
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(400).json({ error: 'Já existe uma disciplina com este código.' });
    }
    return res.status(500).json({ error: 'Erro ao atualizar disciplina.' });
  }
};

// Excluir uma disciplina global
export const deleteGlobalSubject = async (req, res) => {
  try {
    const { id } = req.params;

    const subject = await Subject.findByPk(id);
    if (!subject) {
      return res.status(404).json({ error: 'Disciplina não encontrada.' });
    }

    // O Sequelize impede ou limpa dependências dependendo das suas restrições de chaves estrangeiras
    await subject.destroy();
    return res.status(200).json({ message: 'Disciplina excluída com sucesso do catálogo.' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao excluir disciplina. Ela pode estar vinculada a uma matriz ativa.' });
  }
};

// Criar disciplina global (catálogo da instituição)
export const createGlobalSubject = async (req, res) => {
  try {
    const { nome, codigo } = req.body;
    if (!nome || !codigo) {
      return res.status(400).json({ error: 'Nome e código/sigla são obrigatórios.' });
    }

    const subject = await Subject.create({ nome, codigo , AccountId : req.user.id });
    return res.status(201).json(subject);
  } catch (error) {
    console.error(error);
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(400).json({ error: 'Já existe uma disciplina com este código.' });
    }
    return res.status(500).json({ error: 'Erro ao cadastrar disciplina global.' });
  }
};

// Listar todas as disciplinas globais
export const getGlobalSubjects = async (req, res) => {
  try {
    const subjects = await Subject.findAll({ 
      where: { AccountId: req.user.id }, // Disciplinas puras não têm SemesterId
      order: [['nome', 'ASC']] 
    });
    return res.status(200).json(subjects);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao listar disciplinas.' });
  }
};