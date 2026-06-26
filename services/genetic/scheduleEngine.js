import { getRandomDaySmart, getTemposForShift } from './geneticUtils.js';
import { calculateFitness } from './fitnessCalculator.js';

// Configurações otimizadas do motor para convergência rígida
const POPULATION_SIZE = 80;   
const GENERATIONS = 300;      
const MUTATION_RATE = 0.20;   
const ELITISM_COUNT = 6;      
const GREEDY_SEED_RATIO = 0.10;

const safeClone = (obj) => JSON.parse(JSON.stringify(obj, (key, value) => (value === undefined ? null : value)));

// =========================================================================
// AUXILIARES DE CONVERSÃO DE FORMATO (Flat <-> Bloco)
// =========================================================================
const toBlockChromosome = (flatChrom) => {
  const map = new Map();
  flatChrom.forEach(slot => {
    const key = `${slot.classId}|${slot.subjectId}`;
    if (!map.has(key)) {
      map.set(key, {
        groupKey: key,
        classId: slot.classId,
        subjectId: slot.subjectId,
        podeDividir: slot.podeDividir,
        diaObrigatorio: slot.diaObrigatorio,
        tempo_inicio: slot.tempo_inicio,
        turno: slot.turno,
        teacherId: slot.teacherId || null,
        isExclusiva: slot.isExclusiva,
        slots: []
      });
    }
    map.get(key).slots.push(slot);
  });
  return Array.from(map.values());
};

const toFlatChromosome = (blockChrom) => {
  const flat = [];
  blockChrom.forEach(group => {
    group.slots.forEach(slot => {
      flat.push({ ...slot, teacherId: group.teacherId });
    });
  });
  return flat;
};

// =========================================================================
// OPERADORES GENÉTICOS
// =========================================================================
const blockCrossover = (parentA, parentB) => {
  const mapB = new Map(parentB.map(g => [g.groupKey, g]));
  const child = [];
  
  for (const groupA of parentA) {
    const groupB = mapB.get(groupA.groupKey);
    child.push(safeClone(Math.random() < 0.5 ? groupA : (groupB || groupA)));
  }
  return child;
};

const blockMutate = (blockChrom, semester, currentMutationRate) => {
  return blockChrom.map(group => {
    if (Math.random() > currentMutationRate) return group;
    // PROTEÇÃO: Ignora slots manuais, não alocados, ou com regras rígidas
    if (group.slots.some(s => s.manual || s.day === null)) return group; 
    if (group.diaObrigatorio || group.isExclusiva || group.tempo_inicio) return group;

    const mutatedGroup = safeClone(group);
    let randomDay = getRandomDaySmart();
    if (!group.podeDividir && randomDay === "Sáb") randomDay = "Seg"; 

    const shift = randomDay === "Sáb" ? "matutino" : group.turno;
    const maxTempos = getTemposForShift(semester, shift);

    if (!group.podeDividir) {
      const totalTempos = group.slots.length;
      const limiteInicio = Math.max(1, maxTempos - totalTempos + 1);
      const startTempo = Math.floor(Math.random() * limiteInicio) + 1;

      mutatedGroup.slots.forEach((slot, idx) => {
        slot.day = randomDay;
        slot.tempo = startTempo + idx;
      });
    } else {
      mutatedGroup.slots.forEach(slot => {
        let d = getRandomDaySmart();
        const s = d === "Sáb" ? "matutino" : group.turno;
        slot.day = d;
        slot.tempo = Math.floor(Math.random() * getTemposForShift(semester, s)) + 1;
      });
    }
    return mutatedGroup;
  });
};

// =========================================================================
// FÁBRICA DE CROMOSSOMOS (População Aleatória)
// =========================================================================
const createRandomChromosome = (requiredLessons, semester, manualSlotsMap) => {
  const schedule = [];
  const allocatedSlots = new Set(); 
  const teacherCache = new Map();
  const groups = new Map();
  const lockedDaysPerClass = new Map();

  requiredLessons.forEach(lesson => {
    const key = `${lesson.classId}|${lesson.subjectId}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(lesson);
  });

  let groupsArray = Array.from(groups.values());
  
  // ORDENAÇÃO: Garante que exclusivas e dias fixos preencham a grade primeiro em TODOS os indivíduos
  groupsArray.sort((a, b) => {
    const fA = a[0]; const fB = b[0];
    let scoreA = 0; let scoreB = 0;
    if (fA.isExclusiva) scoreA += 1000;
    if (fA.diaObrigatorio) scoreA += 100;
    if (fA.tempo_inicio) scoreA += 10;
    if (!fA.podeDividir) scoreA += 1;
    if (fB.isExclusiva) scoreB += 1000;
    if (fB.diaObrigatorio) scoreB += 100;
    if (fB.tempo_inicio) scoreB += 10;
    if (!fB.podeDividir) scoreB += 1;
    
    if (scoreA !== scoreB) return scoreB - scoreA;
    return Math.random() - 0.5; // O resto é aleatório
  });

  groupsArray.forEach((lessons) => {
    const firstLesson = lessons[0];
    const groupKey = `${firstLesson.classId}|${firstLesson.subjectId}`;
    let allocated = false;
    let attempts = 0;

    let teacherId = null;
    if (teacherCache.has(groupKey)) {
      teacherId = teacherCache.get(groupKey);
    } else if (firstLesson.candidates && firstLesson.candidates.length > 0) {
      teacherId = firstLesson.candidates[Math.floor(Math.random() * firstLesson.candidates.length)];
      teacherCache.set(groupKey, teacherId);
    }

    while (!allocated && attempts < 200) {
      attempts++;
      let randomDay = firstLesson.diaObrigatorio ? firstLesson.diaObrigatorio : getRandomDaySmart();
      
      if (!firstLesson.isExclusiva && lockedDaysPerClass.has(`${firstLesson.classId}|${randomDay}`)) continue;
      if (!firstLesson.podeDividir && randomDay === "Sáb") continue; 

      const shift = randomDay === "Sáb" ? "matutino" : firstLesson.turno;
      const maxTempos = getTemposForShift(semester, shift);

      if (!firstLesson.podeDividir) {
        const totalTempos = lessons.length;
        const startTempo = firstLesson.tempo_inicio || (Math.floor(Math.random() * Math.max(1, maxTempos - totalTempos + 1)) + 1);
        
        if (startTempo + totalTempos - 1 > maxTempos) continue;

        let blockValid = true;
        const proposedSlots = [];

        for (let i = 0; i < totalTempos; i++) {
          const currentTempo = startTempo + i;
          const slotKey = `${firstLesson.classId}|${randomDay}|${currentTempo}`;

          if (manualSlotsMap.has(slotKey) || allocatedSlots.has(slotKey)) {
            blockValid = false;
            break;
          }
          proposedSlots.push({ lesson: lessons[i], day: randomDay, tempo: currentTempo });
        }

        if (blockValid) {
          proposedSlots.forEach(p => {
            allocatedSlots.add(`${firstLesson.classId}|${p.day}|${p.tempo}`);
            schedule.push({ ...p.lesson, teacherId, day: p.day, tempo: p.tempo, manual: false });
          });
          if (firstLesson.isExclusiva) lockedDaysPerClass.set(`${firstLesson.classId}|${randomDay}`, true);
          allocated = true;
        }
      } else {
        let allTemposAllocated = true;
        const proposedSlots = [];
        const localAllocated = new Set();
        
        for (let i = 0; i < lessons.length; i++) {
          let tempoAllocated = false;
          let tempoAttempts = 0;

          while (!tempoAllocated && tempoAttempts < 30) {
            tempoAttempts++;
            let d = firstLesson.diaObrigatorio ? firstLesson.diaObrigatorio : getRandomDaySmart();
            if (!firstLesson.isExclusiva && lockedDaysPerClass.has(`${firstLesson.classId}|${d}`)) continue;

            const s = d === "Sáb" ? "matutino" : firstLesson.turno;
            const mT = getTemposForShift(semester, s);
            const t = firstLesson.tempo_inicio && i === 0 ? firstLesson.tempo_inicio : Math.floor(Math.random() * mT) + 1;

            const slotKey = `${firstLesson.classId}|${d}|${t}`;
            if (!manualSlotsMap.has(slotKey) && !allocatedSlots.has(slotKey) && !localAllocated.has(slotKey)) {
              proposedSlots.push({ lesson: lessons[i], day: d, tempo: t });
              localAllocated.add(slotKey);
              tempoAllocated = true;
            }
          }

          if (!tempoAllocated) {
            allTemposAllocated = false;
            break;
          }
        }

        if (allTemposAllocated) {
          proposedSlots.forEach(p => {
            allocatedSlots.add(`${firstLesson.classId}|${p.day}|${p.tempo}`);
            schedule.push({ ...p.lesson, teacherId, day: p.day, tempo: p.tempo, manual: false });
          });
          if (firstLesson.isExclusiva) lockedDaysPerClass.set(`${firstLesson.classId}|${proposedSlots[0].day}`, true);
          allocated = true;
        }
      }
    }

    // DESCARTE SEGURO: Aulas vão para "Não Alocadas" ao invés de forçar colisão
    if (!allocated) {
      lessons.forEach(lesson => {
        schedule.push({ ...lesson, teacherId: teacherId || null, day: null, tempo: null, manual: false });
      });
    }
  });

  return schedule;
};

// =========================================================================
// FÁBRICA DE CROMOSSOMOS GULOSA (Greedy Seed - Varredura Sistemática)
// =========================================================================
const createGreedyChromosome = (requiredLessons, semester, manualSlotsMap) => {
  const schedule = [];
  const allocatedSlots = new Set();
  const teacherCache = new Map();
  const lockedDaysPerClass = new Map();

  const groupsMap = new Map();
  requiredLessons.forEach(lesson => {
    const key = `${lesson.classId}|${lesson.subjectId}`;
    if (!groupsMap.has(key)) groupsMap.set(key, []);
    groupsMap.get(key).push(lesson);
  });

  const sortedGroups = Array.from(groupsMap.values()).sort((a, b) => {
    const fA = a[0]; const fB = b[0];
    let scoreA = 0; let scoreB = 0;
    if (fA.isExclusiva) scoreA += 1000;
    if (fA.diaObrigatorio) scoreA += 100;
    if (fA.tempo_inicio) scoreA += 10;
    if (!fA.podeDividir) scoreA += 1;
    if (fB.isExclusiva) scoreB += 1000;
    if (fB.diaObrigatorio) scoreB += 100;
    if (fB.tempo_inicio) scoreB += 10;
    if (!fB.podeDividir) scoreB += 1;
    if (scoreA !== scoreB) return scoreB - scoreA;
    return b.length - a.length;
  });

  const shuffleDays = (dias) => {
    const arr = [...dias];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };

  sortedGroups.forEach((lessons) => {
    const firstLesson = lessons[0];
    const groupKey = `${firstLesson.classId}|${firstLesson.subjectId}`;
    
    let teacherId = null;
    if (teacherCache.has(groupKey)) {
      teacherId = teacherCache.get(groupKey);
    } else if (firstLesson.candidates && firstLesson.candidates.length > 0) {
      teacherId = firstLesson.candidates[Math.floor(Math.random() * firstLesson.candidates.length)];
      teacherCache.set(groupKey, teacherId);
    }

    const buildCandidateDays = () => {
      if (firstLesson.diaObrigatorio) return [firstLesson.diaObrigatorio];
      return shuffleDays(["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"]);
    };

    let allocated = false;
    const candidateDays = buildCandidateDays();

    if (!firstLesson.podeDividir) {
      const totalTempos = lessons.length;
      
      for (const day of candidateDays) {
        if (allocated) break;
        if (!firstLesson.podeDividir && day === "Sáb") continue;
        if (!firstLesson.isExclusiva && lockedDaysPerClass.has(`${firstLesson.classId}|${day}`)) continue;

        const maxTempos = getTemposForShift(semester, firstLesson.turno);
        const limiteInicio = Math.max(1, maxTempos - totalTempos + 1);

        let startRange = firstLesson.tempo_inicio ? [firstLesson.tempo_inicio] : Array.from({length: limiteInicio}, (_, i) => i + 1);

        for (const startTempo of startRange) {
          if (startTempo + totalTempos - 1 > maxTempos) continue;
          
          const proposedSlots = [];
          let blockValid = true;

          for (let i = 0; i < totalTempos; i++) {
            const currentTempo = startTempo + i;
            const slotKey = `${firstLesson.classId}|${day}|${currentTempo}`;
            if (manualSlotsMap.has(slotKey) || allocatedSlots.has(slotKey)) {
              blockValid = false;
              break;
            }
            proposedSlots.push({ lesson: lessons[i], day, tempo: currentTempo });
          }

          if (blockValid) {
            proposedSlots.forEach(p => {
              allocatedSlots.add(`${firstLesson.classId}|${p.day}|${p.tempo}`);
              schedule.push({ ...p.lesson, teacherId, day: p.day, tempo: p.tempo, manual: false });
            });
            if (firstLesson.isExclusiva) lockedDaysPerClass.set(`${firstLesson.classId}|${day}`, true);
            allocated = true;
            break;
          }
        }
      }
    } else {
      const proposedSlots = [];
      const localAllocated = new Set();
      let allTemposAllocated = true;

      for (let i = 0; i < lessons.length; i++) {
        let tempoAllocated = false;

        for (const day of candidateDays) {
          if (tempoAllocated) break;
          if (!firstLesson.isExclusiva && lockedDaysPerClass.has(`${firstLesson.classId}|${day}`)) continue;

          const shift = day === "Sáb" ? "matutino" : firstLesson.turno;
          const maxTempos = getTemposForShift(semester, shift);
          let tempos = firstLesson.tempo_inicio && i===0 ? [firstLesson.tempo_inicio] : Array.from({length: maxTempos}, (_, idx) => idx + 1).sort(()=>Math.random()-0.5);

          for (const t of tempos) {
            const slotKey = `${firstLesson.classId}|${day}|${t}`;
            if (!manualSlotsMap.has(slotKey) && !allocatedSlots.has(slotKey) && !localAllocated.has(slotKey)) {
              proposedSlots.push({ lesson: lessons[i], day, tempo: t });
              localAllocated.add(slotKey);
              tempoAllocated = true;
              break;
            }
          }
        }

        if (!tempoAllocated) {
          allTemposAllocated = false;
          break;
        }
      }

      if (allTemposAllocated) {
        proposedSlots.forEach(p => {
          allocatedSlots.add(`${firstLesson.classId}|${p.day}|${p.tempo}`);
          schedule.push({ ...p.lesson, teacherId, day: p.day, tempo: p.tempo, manual: false });
        });
        if (firstLesson.isExclusiva) lockedDaysPerClass.set(`${firstLesson.classId}|${proposedSlots[0].day}`, true);
        allocated = true;
      }
    }

    // DESCARTE SEGURO
    if (!allocated) {
      lessons.forEach(lesson => {
        schedule.push({ ...lesson, teacherId: teacherId || null, day: null, tempo: null, manual: false });
      });
    }
  });

  return schedule;
};

// =========================================================================
// MOTOR EVOLUTIVO PRINCIPAL 
// =========================================================================
export const runEvolutionEngine = (requiredLessons, semester, manualSlotsMap, prefsByTeacher) => {
  // 1. PRÉ-PROCESSAMENTO: Mapeia as aulas manuais existentes e desconta a carga horária
  const manualCountMap = new Map(); 

  if (manualSlotsMap && manualSlotsMap.size > 0) {
    for (const [key, val] of manualSlotsMap.entries()) {
      const parts = key.split('|');
      if (parts.length < 3) continue;
      const [classId] = parts;
      const subjectId = val.SubjectId || val.subjectId;
      const teacherId = val.TeacherId || val.teacherId;

      if (classId && subjectId) {
        const mKey = `${classId}|${subjectId}`;
        if (!manualCountMap.has(mKey)) {
          manualCountMap.set(mKey, { count: 0, teacherIds: new Set() });
        }
        const data = manualCountMap.get(mKey);
        data.count++;
        if (teacherId) {
          data.teacherIds.add(teacherId);
        }
      }
    }
  }

  // 2. RECONSTRUÇÃO: Desconta as aulas já alocadas e força o mesmo professor nas restantes
  const processedLessons = [];
  const removedCounters = new Map();

  requiredLessons.forEach(lesson => {
    const mKey = `${lesson.classId}|${lesson.subjectId}`;
    const manualData = manualCountMap.get(mKey);

    if (manualData) {
      const alreadyRemoved = removedCounters.get(mKey) || 0;
      if (alreadyRemoved < manualData.count) {
        removedCounters.set(mKey, alreadyRemoved + 1);
      } else {
        const updatedLesson = { ...lesson };
        if (manualData.teacherIds.size > 0) {
          updatedLesson.candidates = Array.from(manualData.teacherIds);
        }
        processedLessons.push(updatedLesson);
      }
    } else {
      processedLessons.push(lesson);
    }
  });

  const greedySeedCount = Math.max(1, Math.ceil(POPULATION_SIZE * GREEDY_SEED_RATIO));

  let population = Array.from({ length: POPULATION_SIZE }, (_, idx) => {
    const chrom = idx < greedySeedCount
      ? createGreedyChromosome(processedLessons, semester, manualSlotsMap)
      : createRandomChromosome(processedLessons, semester, manualSlotsMap);
    return { chromosome: chrom, fitness: calculateFitness(chrom, prefsByTeacher) };
  });

  for (let gen = 0; gen < GENERATIONS; gen++) {
    population.sort((a, b) => b.fitness - a.fitness);
    const nextGeneration = [];

    for (let i = 0; i < ELITISM_COUNT; i++) { 
      nextGeneration.push(population[i]); 
    }

    while (nextGeneration.length < POPULATION_SIZE) {
      const selectParent = () => {
        const i1 = population[Math.floor(Math.random() * POPULATION_SIZE)];
        const i2 = population[Math.floor(Math.random() * POPULATION_SIZE)];
        return i1.fitness > i2.fitness ? i1.chromosome : i2.chromosome;
      };

      const parentA = selectParent();
      const parentB = selectParent();

      const blockA = toBlockChromosome(parentA);
      const blockB = toBlockChromosome(parentB);

      let childBlock = blockCrossover(blockA, blockB);

      const currentMutationRate = MUTATION_RATE * (1 - (gen / GENERATIONS)); 
      childBlock = blockMutate(childBlock, semester, currentMutationRate);

      const childChromosome = toFlatChromosome(childBlock);

      nextGeneration.push({ 
        chromosome: childChromosome, 
        fitness: calculateFitness(childChromosome, prefsByTeacher) 
      });
    }
    population = nextGeneration;
  }

  population.sort((a, b) => b.fitness - a.fitness);
  return {
    bestChromosome: population[0].chromosome,
    fitnessScore: population[0].fitness
  };
};