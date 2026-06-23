import { Semester, Class, Subject, Teacher, TeacherPreference, ScheduleSlot } from '../models/index.js';

const ALL_DAYS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const WEEK_DAYS = ["Seg", "Ter", "Qua", "Qui", "Sex"];

// Configurações do algoritmo genético
const POPULATION_SIZE = 60;   
const GENERATIONS = 150;      
const MUTATION_RATE = 0.15;   
const ELITISM_COUNT = 4;      

export const runGeneticScheduleAlgorithm = async (semesterId, transaction) => {
  // 1. CARGA DE DADOS DO BANCO
  const semester = await Semester.findByPk(semesterId, { transaction });
  if (!semester) {
    throw new Error("Semestre não encontrado.");
  }

  const classes = await Class.findAll({ where: { SemesterId: semesterId }, transaction });
  const subjects = await Subject.findAll({ 
    where: { SemesterId: semesterId }, 
    include: [{ model: Class, through: { attributes: [] } }], 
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

  const prefsByTeacher = new Map(teachers.map(t => [t.id, t.TeacherPreference]));
  const subsByTeacher = new Map(teachers.map(t => [t.id, new Set(t.PreferredSubjects.map(s => s.id))]));

  const getTemposForShift = (shift) => {
    if (shift === "matutino") return semester.tempos_manha;
    if (shift === "vespertino") return semester.tempos_tarde;
    return semester.tempos_noite;
  };

  // 2. EXTRAIR OS GENES (Carga horária e regras de divisão/bloco)
  const requiredLessons = [];
  subjects.forEach(subject => {
    subject.Classes.forEach(cls => {
      const candidates = teachers.filter(t => subsByTeacher.get(t.id)?.has(subject.id)).map(t => t.id);
      
      for (let i = 0; i < subject.carga_tempos; i++) {
        requiredLessons.push({
          subjectId: subject.id,
          diaObrigatorio: subject.dia_obrigatorio || null, 
          podeDividir: subject.pode_dividir ?? false, 
          cargaTotal: subject.carga_tempos,
          classId: cls.id,
          candidates: candidates,
          turno: cls.turno
        });
      }
    });
  });

  const manualSlotsMap = new Map(preservedSlots.map(s => [`${s.ClassId}|${s.dia}|${s.tempo}`, s]));

  const getRandomDaySmart = () => {
    if (Math.random() > 0.15) return WEEK_DAYS[Math.floor(Math.random() * WEEK_DAYS.length)];
    return ALL_DAYS[Math.floor(Math.random() * ALL_DAYS.length)];
  };

  // ETAPA A: CRIAR INDIVÍDUO ALEATÓRIO
  const createRandomChromosome = () => {
    const schedule = [];

    requiredLessons.forEach(lesson => {
      let allocated = false;
      let attempts = 0;

      while (!allocated && attempts < 100) {
        attempts++;
        const randomDay = lesson.diaObrigatorio ? lesson.diaObrigatorio : getRandomDaySmart();
        const shift = randomDay === "Sáb" ? "matutino" : lesson.turno;
        const maxTempos = getTemposForShift(shift);
        const randomTempo = Math.floor(Math.random() * maxTempos) + 1;

        const key = `${lesson.classId}|${randomDay}|${randomTempo}`;
        if (manualSlotsMap.has(key)) {
          const ms = manualSlotsMap.get(key);
          if (ms.SubjectId === lesson.subjectId) {
            schedule.push({ classId: lesson.classId, subjectId: lesson.subjectId, diaObrigatorio: lesson.diaObrigatorio, podeDividir: lesson.podeDividir, cargaTotal: lesson.cargaTotal, teacherId: ms.TeacherId, day: randomDay, tempo: randomTempo, manual: true, turno: lesson.turno });
            allocated = true;
            break;
          }
          continue; 
        }

        const teacherId = lesson.candidates.length > 0 ? lesson.candidates[Math.floor(Math.random() * lesson.candidates.length)] : null;

        schedule.push({
          classId: lesson.classId, subjectId: lesson.subjectId, diaObrigatorio: lesson.diaObrigatorio, podeDividir: lesson.podeDividir, cargaTotal: lesson.cargaTotal,
          teacherId: teacherId, day: randomDay, tempo: randomTempo, manual: false, turno: lesson.turno
        });
        allocated = true;
      }
    });

    return schedule;
  };

  // ETAPA B: FUNÇÃO DE APTIDÃO (FITNESS)
  const calculateFitness = (chromosome) => {
    let penalty = 0;
    let reward = 0;

    const classSlots = new Set();      
    const teacherSlots = new Set();    
    const teacherDaysAllocated = new Map(); // Guarda um Set com os dias de trabalho de cada prof
    const subjectDistribution = new Map();

    chromosome.forEach(slot => {
      const cKey = `${slot.classId}|${slot.day}|${slot.tempo}`;
      const tKey = slot.teacherId ? `${slot.teacherId}|${slot.day}|${slot.tempo}` : null;

      if (classSlots.has(cKey)) penalty += 1000; 
      else classSlots.add(cKey);

      if (tKey) {
        if (teacherSlots.has(tKey)) penalty += 1000; 
        else teacherSlots.add(tKey);
        
        // SUBSTITUA A CONTAGEM BRUTA POR ESTE BLOCO:
        if (!teacherDaysAllocated.has(slot.teacherId)) {
          teacherDaysAllocated.set(slot.teacherId, new Set());
        }
        teacherDaysAllocated.get(slot.teacherId).add(slot.day);
      }

      if (slot.day === "Sáb") penalty += 150; 
      if (slot.diaObrigatorio && slot.day !== slot.diaObrigatorio) penalty += 800; 

      const distKey = `${slot.classId}|${slot.subjectId}`;
      if (!subjectDistribution.has(distKey)) subjectDistribution.set(distKey, []);
      subjectDistribution.get(distKey).push(slot);

      if (slot.teacherId) {
        const pref = prefsByTeacher.get(slot.teacherId);
        if (pref && pref.dias && pref.dias.length > 0) {
          if (pref.dias.includes(slot.day)) reward += 15;
          else penalty += 50;
        }
      } else {
        penalty += 200;
      }
    });

    // Análise de agrupamento e divisão
    subjectDistribution.forEach((slots, distKey) => {
      const firstSlot = slots[0];
      const daysAllocated = new Map();
      slots.forEach(s => {
        if (!daysAllocated.has(s.day)) daysAllocated.set(s.day, []);
        daysAllocated.get(s.day).push(s.tempo);
      });

      const totalDiasDiferentes = daysAllocated.size;

      if (!firstSlot.podeDividir) {
        if (totalDiasDiferentes > 1) penalty += (totalDiasDiferentes - 1) * 900; 
        daysAllocated.forEach((tempos, day) => {
          tempos.sort((a, b) => a - b);
          for (let i = 0; i < tempos.length - 1; i++) {
            if (tempos[i+1] !== tempos[i] + 1) penalty += 600; 
          }
        });
      } else {
        if (totalDiasDiferentes > 1) reward += 100; 
      }
    });

    teacherDaysAllocated.forEach((daysSet, teacherId) => {
      const pref = prefsByTeacher.get(teacherId);
      const maxDiasTrabalho = pref ? pref.aulas_max : 6; // aulas_max agora representa o teto de dias semanais
      const totalDiasAlocados = daysSet.size;

      // Se o algoritmo espalhou o professor por mais dias do que ele aceita trabalhar:
      if (totalDiasAlocados > maxDiasTrabalho) {
        penalty += (totalDiasAlocados - maxDiasTrabalho) * 500; // Penalidade pesada por quebrar o teto de dias
      } else {
        reward += 50; // Recompensa se respeitou o teto contratual de dias
      }
    });

    return reward - penalty;
  };

  const crossover = (parentA, parentB) => {
    const cutPoint = Math.floor(Math.random() * parentA.length);
    const child = [];
    for (let i = 0; i < parentA.length; i++) {
      child.push(i < cutPoint ? { ...parentA[i] } : { ...parentB[i] });
    }
    return child;
  };

  const mutate = (chromosome) => {
    return chromosome.map(slot => {
      if (slot.manual || Math.random() > MUTATION_RATE) return slot;

      const randomDay = slot.diaObrigatorio ? slot.diaObrigatorio : getRandomDaySmart();
      const shift = randomDay === "Sáb" ? "matutino" : slot.turno;
      const maxTempos = getTemposForShift(shift);
      const randomTempo = Math.floor(Math.random() * maxTempos) + 1;

      return { ...slot, day: randomDay, tempo: randomTempo };
    });
  };

  // LOOP EVOLUTIVO
  let population = Array.from({ length: POPULATION_SIZE }, () => {
    const chrom = createRandomChromosome();
    return { chromosome: chrom, fitness: calculateFitness(chrom) };
  });

  for (let gen = 0; gen < GENERATIONS; gen++) {
    population.sort((a, b) => b.fitness - a.fitness);
    const nextGeneration = [];

    for (let i = 0; i < ELITISM_COUNT; i++) { nextGeneration.push(population[i]); }

    while (nextGeneration.length < POPULATION_SIZE) {
      const selectParent = () => {
        const i1 = population[Math.floor(Math.random() * POPULATION_SIZE)];
        const i2 = population[Math.floor(Math.random() * POPULATION_SIZE)];
        return i1.fitness > i2.fitness ? i1.chromosome : i2.chromosome;
      };

      const parentA = selectParent();
      const parentB = selectParent();
      let childChromosome = crossover(parentA, parentB);
      childChromosome = mutate(childChromosome);

      nextGeneration.push({ chromosome: childChromosome, fitness: calculateFitness(childChromosome) });
    }
    population = nextGeneration;
  }

  population.sort((a, b) => b.fitness - a.fitness);
  const bestSolution = population[0].chromosome;

  // 3. PREPARAR SLOTS PARA INSERÇÃO
  const slotsToInsert = [];
  bestSolution.forEach(slot => {
    if (!slot.manual) {
      slotsToInsert.push({
        SemesterId: semesterId, ClassId: slot.classId, SubjectId: slot.subjectId,
        TeacherId: slot.teacherId, dia: slot.day, tempo: slot.tempo, manual_override: false
      });
    }
  });

  // Limpeza dos automáticos antigos antes de salvar a nova melhor solução
  await ScheduleSlot.destroy({ where: { SemesterId: semesterId, manual_override: false }, transaction });
  
  if (slotsToInsert.length > 0) {
    await ScheduleSlot.bulkCreate(slotsToInsert, { transaction });
  }

  return {
    fitnessScore: population[0].fitness,
    slotsCriados: slotsToInsert.length,
    slotsTotais: bestSolution.length
  };
};