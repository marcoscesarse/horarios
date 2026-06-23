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
    include: [{ model: Course, include: [{ model: Subject, through: { attributes: ['carga_tempos', 'dia_obrigatorio', 'pode_dividir', 'periodo_letivo'] } }] }],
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
  const activeSubjectIds = new Set(activeOffers.map(o => o.CourseSubjectId));
  const prefsByTeacher = new Map(teachers.map(t => [t.id, t.TeacherPreference]));
  const subsByTeacher = new Map(teachers.map(t => [t.id, new Set(t.PreferredSubjects.map(s => s.id))]));
  const manualSlotsMap = new Map(preservedSlots.map(s => [`${s.ClassId}|${s.dia}|${s.tempo}`, s]));

  // 2. EXTRAÇÃO DOS GENES BASEADO EM CURSOS E OFERTA DO SEMESTRE
  const requiredLessons = [];

  classes.forEach(cls => {
    if (!cls.Course) return; 

    const matrizDoPeriodo = cls.Course.Subjects.filter(
      sub => sub.CourseSubject.periodo_letivo === cls.periodo_letivo
    );

    matrizDoPeriodo.forEach(subject => {

      const matrixId = subject.CourseSubject.id;
      // Regra da Disciplina Ofertada no Semestre
      if (!activeSubjectIds.has(matrixId)) return;

      const { carga_tempos, dia_obrigatorio, pode_dividir } = subject.CourseSubject;
      const candidates = teachers.filter(t => subsByTeacher.get(t.id)?.has(subject.id)).map(t => t.id);
      
      for (let i = 0; i < carga_tempos; i++) {
        requiredLessons.push({
          subjectId: subject.id,
          diaObrigatorio: dia_obrigatorio || null, 
          podeDividir: pode_dividir ?? false, 
          cargaTotal: carga_tempos,
          classId: cls.id,
          candidates: candidates,
          turno: cls.turno
        });
      }
    });
  });

  if (requiredLessons.length === 0) {
    return { fitnessScore: 0, slotsCriados: 0, slotsTotais: 0, message: "Nenhuma disciplina ativa ofertada neste semestre." };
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