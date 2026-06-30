import { Semester,Class, SemesterSubject, Subject, Course, CourseSubject } from '../models/index.js'; // Ajuste o caminho e o nome do seu modelo

export const getSemesters = async (req, res) => {
  try {
    // 💡 Filtra buscando apenas os semestres pertencentes ao AccountId extraído do JWT
    const accountId = req.user.id; 
    
    const semesters = await Semester.findAll({ 
      where: { AccountId: accountId }, 
      order: [['createdAt', 'DESC']] 
    });
    
    return res.status(200).json(semesters);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao buscar semestres.' });
  }
};

export const createSemester = async (req, res) => {
  try {
    const { name } = req.body;
    // 💡 Vincula o novo semestre ao AccountId do usuário logado
    const semester = await Semester.create({ 
      name, 
      AccountId: req.user.id 
    });
    return res.status(201).json(semester);
  } catch (error) {
    return res.status(500).json({ error: 'Erro ao criar semestre.' });
  }
};

export const addClassToSemester = async (req, res) => {
  try {
    const { name, turno } = req.body;
    const newClass = await Class.create({
      name,
      turno,
      SemesterId: req.params.semesterId
    });
    res.status(201).json(newClass);
  } catch (error) {
    res.status(500).json({ error: 'Erro ao criar turma.' });
  }
}

export const getSemestersByUser= async(req,res)=>{
  try {
    const semesters = await Semester.findAll({
      where: { AccountId: req.params.AccountId },
      order: [['createdAt', 'DESC']]
    });
    return res.status(200).json(semesters);
  } catch (error) {
    console.error('Erro ao buscar semestres:', error);
    return res.status(500).json({ error: 'Erro interno ao buscar os per�odos letivos.' });
  }
}

// Fun��o para buscar um �nico semestre pelo ID
export const getSemesterById = async (req, res) => {
  try {
    const { id } = req.params; // Captura o ID vindo da URL

    // Busca o semestre diretamente pela Chave Prim�ria (ID)
    const semester = await Semester.findByPk(id);

    // Se o semestre n�o for encontrado no banco, retorna 404
    if (!semester) {
      return res.status(404).json({ error: 'Per�odo letivo n�o encontrado.' });
    }

    // Retorna os dados do semestre encontrado
    return res.status(200).json(semester);
  } catch (error) {
    console.error('Erro ao buscar detalhe do semestre:', error);
    return res.status(500).json({ error: 'Erro interno ao buscar detalhes do per�odo.' });
  }
};
/****
 * Semester-Subject
 */
// Listar disciplinas da matriz de um curso com o status de oferta neste semestre
export const getSubjectsOfferStatus = async (req, res) => {
  try {
    const { semesterId, courseId } = req.query;

    if (!semesterId || !courseId) {
      return res.status(400).json({ error: 'semesterId e courseId são obrigatórios.' });
    }

    // Buscar turmas ativas

    const activeClasses = await Class.findAll({
      where: { SemesterId: semesterId , CourseId: courseId },
      attributes: ['periodo_letivo']
    });

    // Se não houver nenhuma turma cadastrada, retornamos uma lista vazia imediatamente
    if (!activeClasses || activeClasses.length === 0) {
      return res.status(200).json([]);
    }
    
    const activePeriods = [...new Set(activeClasses.map(c => Number(c.periodo_letivo)))];
    
    // 1. Busca os itens da matriz do curso específico, trazendo os dados da matéria
    const matrixItems = await CourseSubject.findAll({
      where: { CourseId: courseId , periodo_letivo: activePeriods },
      include: [{ model: Subject, attributes: ['nome', 'codigo'] }],
      order: [['periodo_letivo', 'ASC']]
    });

    // 2. Busca quais itens dessa matriz já foram ativados especificamente para ESSE semestre
    const currentOffers = await SemesterSubject.findAll({
      where: { 
        SemesterId: semesterId,
        CourseSubjectId: matrixItems.map(item => item.id) // Filtra apenas chaves dessa matriz
      }
    });
    
    const offeredMatrixIds = new Set(currentOffers.map(o => o.CourseSubjectId));

    // 3. Monta o resultado unificado para o Front-end
    const result = matrixItems.map(item => ({
      id: item.id, // ATENÇÃO: Esse agora é o ID do CourseSubject (vínculo da matriz)!
      nome: item.Subject.nome,
      codigo: item.Subject.codigo,
      periodo_letivo: item.periodo_letivo,
      ofertada: offeredMatrixIds.has(item.id) // Isolado por curso!
    }));

    return res.status(200).json(result);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao buscar oferta de disciplinas.' });
  }
};

// Toggle de Oferta Inteligente (Isolado por Matriz/Curso)
export const toggleSubjectOffer = async (req, res) => {
  try {
    const { semesterId, subjectId, ofertada } = req.body; 
    // Nota: O front-end vai enviar o ID do item da matriz no campo "subjectId" 

    if (ofertada) {
      // Se marcou como ofertada, cria o registro ligando o semestre àquela matriz de curso
      await SemesterSubject.findOrCreate({
        where: { SemesterId: semesterId, CourseSubjectId: subjectId }
      });
    } else {
      // Se desmarcou, deleta o registro de oferta daquela matriz
      await SemesterSubject.destroy({
        where: { SemesterId: semesterId, CourseSubjectId: subjectId }
      });
    }

    return res.status(200).json({ message: 'Status de oferta atualizado com sucesso!' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao atualizar oferta.' });
  }
};