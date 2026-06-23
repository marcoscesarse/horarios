import { 
  Semester, 
  Teacher, 
  TeacherPreference, 
  Subject, 
  Class, 
  ScheduleSlot 
} from '../models/index.js';

// Endpoint para buscar a grade atual de um semestre (para renderizar na tela)
export const getScheduleBySemester = async (req, res) => {
  try {
    const { semesterId } = req.params;

    const slots = await ScheduleSlot.findAll({
      where: { SemesterId: semesterId },
      include: [
        { model: Class, attributes: ['id', 'name', 'codigo', 'turno'] },
        { model: Teacher, attributes: ['id', 'name'] },
        { model: Subject, attributes: ['id', 'nome', 'codigo'] }
      ],
      order: [
        ['dia', 'ASC'],
        ['tempo', 'ASC']
      ]
    });

    return res.status(200).json(slots);
  } catch (error) {
    console.error('Erro ao buscar grade horária:', error);
    return res.status(500).json({ error: 'Erro ao buscar grade horária.' });
  }
};

// Endpoint principal que dispara o Motor do Algoritmo Genético
export const generateSchedule = async (req, res) => {
  try {
    const { semesterId } = req.params;

    // 1. CARREGAR OS DADOS (AS RESTRIÇÕES DO ALGORITMO)
    
    // Buscar todas as turmas do semestre
    const turmas = await Class.findAll({ where: { SemesterId: semesterId } });
    
    // Buscar todas as disciplinas do semestre
    const disciplinas = await Subject.findAll({ where: { SemesterId: semesterId } });

    // Buscar todos os professores do semestre e suas preferências/disponibilidades
    const professores = await Teacher.findAll({
      where: { SemesterId: semesterId },
      include: [
        { model: TeacherPreference },
        { model: Subject, as: 'PreferredSubjects' } // Mapeado pelo seu alias de competências
      ]
    });

    // Validar se temos dados suficientes para rodar o algoritmo
    if (!turmas.length || !disciplinas.length || !professores.length) {
      return res.status(400).json({ 
        error: 'Dados insuficientes. Certifique-se de ter cadastrado Turmas, Disciplinas e Professores neste semestre.' 
      });
    }

    console.log(`[Algoritmo Genético] Iniciando para o semestre: ${semesterId}`);
    console.log(`-> ${turmas.length} Turmas carregadas.`);
    console.log(`-> ${disciplinas.length} Disciplinas carregadas.`);
    console.log(`-> ${professores.length} Professores com preferências carregados.`);

    // =========================================================================
    // 2. O MOTOR DO ALGORITMO GENÉTICO (ESQUELETO)
    // =========================================================================
    
    // TODO: 
    // - Criar População Inicial (Grades geradas aleatoriamente)
    // - Avaliar Aptidão (Fitness) de cada grade (Checar conflitos de horário/professor)
    // - Loop de Gerações (Seleção, Cruzamento/Crossover e Mutação)
    // - Escolher a melhor grade gerada (Conflito zero ou menor pontuação de erro)

    // Simulando um processamento bem-sucedido enquanto escrevemos o motor matemático:
    // Remover slots antigos que NÃO tenham manual_override ativo antes de salvar a nova grade
    await ScheduleSlot.destroy({ where: { SemesterId: semesterId, manual_override: false } });

    // Resposta temporária de sucesso
    return res.status(200).json({ 
      message: 'Motor do algoritmo iniciado com sucesso!',
      meta: { turmas: turmas.length, disciplinas: disciplinas.length, professores: professores.length }
    });

  } catch (error) {
    console.error('Erro ao executar algoritmo genético:', error);
    return res.status(500).json({ error: 'Erro interno durante a execução do algoritmo genético.' });
  }
};