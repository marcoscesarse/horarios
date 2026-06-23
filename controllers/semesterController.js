import { Semester } from '../models/index.js'; // Ajuste o caminho e o nome do seu modelo

// Função para listar todos os semestres
export const getSemesters = async (req, res) => {
  try {
    // Busca todos os registros ordenando pelos mais recentes
    const semesters = await Semester.findAll({
      order: [['createdAt', 'DESC']]
    });
    
    // Retorna a lista para o front-end com status 200 (OK)
    return res.status(200).json(semesters);
  } catch (error) {
    console.error('Erro ao buscar semestres:', error);
    return res.status(500).json({ error: 'Erro interno ao buscar os períodos letivos.' });
  }
};

// Função para buscar um único semestre pelo ID
export const getSemesterById = async (req, res) => {
  try {
    const { id } = req.params; // Captura o ID vindo da URL

    // Busca o semestre diretamente pela Chave Primária (ID)
    const semester = await Semester.findByPk(id);

    // Se o semestre não for encontrado no banco, retorna 404
    if (!semester) {
      return res.status(404).json({ error: 'Período letivo não encontrado.' });
    }

    // Retorna os dados do semestre encontrado
    return res.status(200).json(semester);
  } catch (error) {
    console.error('Erro ao buscar detalhe do semestre:', error);
    return res.status(500).json({ error: 'Erro interno ao buscar detalhes do período.' });
  }
};