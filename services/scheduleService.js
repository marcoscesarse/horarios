import { 
  Semester, 
  Class, 
  Subject, 
  Teacher, 
  TeacherPreference, 
  ScheduleSlot, 
  Course, 
  SemesterSubject 
} from '../models/index.js';
import { runEvolutionEngine } from './genetic/scheduleEngine.js';

export const runGeneticScheduleAlgorithm = async (semesterId, transaction) => {
  
  // 1. CARGA DE DADOS DO BANCO
  const semester = await Semester.findByPk(semesterId, { transaction });
  if (!semester) throw new Error("Semestre não encontrado.");

  const classes = await Class.findAll({ 
    where: { SemesterId: semesterId },
    include: [{ 
      model: Course, 
      include: [{ 
        model: Subject, 
        // 💡 O MILAGRE ACONTECE AQUI: Adicionamos o 'id' para que o pivot.id exista!
        through: { attributes: ['id', 'carga_tempos', 'dia_obrigatorio', 'pode_dividir', 'periodo_letivo', 'tempo_inicio', 'is_exclusiva'] } 
      }] 
    }],
    transaction 
  });

  const teachers = await Teacher.findAll({
    where: { SemesterId: semesterId },
    include: [{ model: TeacherPreference }, { model: Subject, as: 'PreferredSubjects', through: { attributes: [] } }],
    transaction
  });

  const preservedSlots = await ScheduleSlot.findAll({
    where: { SemesterId: semesterId, manual_override: true }, 
    transaction
  });

  const activeOffers = await SemesterSubject.findAll({
    where: { SemesterId: semesterId, ofertada: true },
    transaction
  });

  // Indexação em Mapas para Performance

  const prefsByTeacher = new Map(teachers.map(t => [t.id, t.TeacherPreference]));
  const subsByTeacher =  new Map(teachers.map(t => [t.id, new Set(t.PreferredSubjects.map(s => s.id))]));
  const manualSlotsMap = new Map(preservedSlots.map(s => [`${s.ClassId}|${s.dia}|${s.tempo}`, s]));

  /// =========================================================================
  // 2. EXTRAÇÃO DOS GENES (Limpa e Definitiva)
  // =========================================================================
  const requiredLessons = [];

  // Mapeia os IDs da matriz que estão ofertados
  const activeSubjectIds = new Set(activeOffers.map(o => o.CourseSubjectId));

  classes.forEach((cls) => {
    if (!cls.Course || !cls.Course.Subjects) return; 

    cls.Course.Subjects.forEach(subject => {
      const pivot = subject.CourseSubject || subject.course_subject;
      if (!pivot || !pivot.id) return; // Agora o pivot.id vai existir!

      // 1. Compatibilidade de Período
      const periodoMatriz = pivot.periodo_letivo || pivot.periodoLetivo;
      if (Number(periodoMatriz) !== Number(cls.periodo_letivo)) return;

      // 2. Validação da Oferta (Cruzando o id do pivot com o banco de ofertas)
      if (!activeSubjectIds.has(pivot.id)) return; 

      const carga_tempos = pivot.carga_tempos || pivot.cargaTempos || 0;
      const dia_obrigatorio = pivot.dia_obrigatorio || pivot.diaObrigatorio;
      const pode_dividir = pivot.pode_dividir || pivot.podeDividir;

      const tempo_inicio = pivot.tempo_inicio || pivot.tempoInicio; 
      const is_exclusiva = pivot.is_exclusiva || pivot.isExclusiva || false;


      const candidates = teachers
        .filter(t => subsByTeacher.get(t.id)?.has(subject.id))
        .map(t => t.id);

      if (dia_obrigatorio && tempo_inicio) {
        for (let i = 0; i < carga_tempos; i++) {
          const tempoAtual = Number(tempo_inicio) + i;
          
          // Trava a grade para que o Algoritmo Genético não mexa nesta célula
          manualSlotsMap.set(`${cls.id}|${dia_obrigatorio}|${tempoAtual}`, {
            SubjectId: subject.id,
            // Pega o primeiro professor apto (se houver candidato)
            TeacherId: candidates.length > 0 ? candidates[0] : null 
          });
        }
      }
      
      for (let i = 0; i < carga_tempos; i++) {
        requiredLessons.push({
          subjectId: subject.id,
          diaObrigatorio: dia_obrigatorio || null, 
          podeDividir: pode_dividir ?? false, 
          cargaTotal: carga_tempos,
          classId: cls.id,
          candidates: candidates,
          turno: cls.turno,
          isExclusiva: is_exclusiva
        });
      }
    });
  });

  console.log(`[ALGORITMO] Total de tempos/aulas gerados para o motor: ${requiredLessons.length}`);
  if (requiredLessons.length === 0) {
    return { 
      fitnessScore: 0, 
      slotsCriados: 0, 
      slotsTotais: 0, 
      message: "Nenhuma disciplina ativa ofertada neste semestre. Verifique se o período_letivo da Turma bate com o da Matriz." 
    };
  }
  // 3. EXECUTAR O MOTOR DE EVOLUÇÃO ISOLADO
  const { bestChromosome, fitnessScore } = runEvolutionEngine(requiredLessons, semester, manualSlotsMap, prefsByTeacher);

  // 4. PREPARAR SLOTS PARA GRAVAÇÃO NO BANCO
  const slotsToInsert = [];
  bestChromosome.forEach(slot => {
    if (!slot.manual) {
      slotsToInsert.push({
        SemesterId: semesterId, ClassId: slot.classId, SubjectId: slot.subjectId,
        TeacherId: slot.teacherId, dia: slot.day, tempo: slot.tempo, manual_override: false
      });
    }
  });

  // Limpeza e Inserção em Massa dentro da Transação
  await ScheduleSlot.destroy({ where: { SemesterId: semesterId, manual_override: false }, transaction });
  
  if (slotsToInsert.length > 0) {
    await ScheduleSlot.bulkCreate(slotsToInsert, { transaction });
  }

  return {
    fitnessScore,
    slotsCriados: slotsToInsert.length,
    slotsTotais: bestChromosome.length
  };
};