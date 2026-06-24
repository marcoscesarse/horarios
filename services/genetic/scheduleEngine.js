import { getRandomDaySmart, getTemposForShift } from './geneticUtils.js';
import { calculateFitness } from './fitnessCalculator.js';

// Configurações otimizadas do motor para convergência rígida
const POPULATION_SIZE = 80;   
const GENERATIONS = 200;      
const MUTATION_RATE = 0.20;   
const ELITISM_COUNT = 6;      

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
        turno: slot.turno,
        teacherId: slot.teacherId,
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
      flat.push({
        ...slot,
        teacherId: group.teacherId // Garante sincronia do professor no bloco
      });
    });
  });
  return flat;
};

// =========================================================================
// OPERADORES GENÉTICOS EXCLUSIVOS EM BLOCO (Substituem o comportamento flat)
// =========================================================================
const blockCrossover = (parentA, parentB) => {
  const child = [];
  // Como a ordem dos grupos é idêntica, fazemos um cruzamento uniforme por matéria
  for (let i = 0; i < parentA.length; i++) {
    if (Math.random() < 0.5) {
      child.push(JSON.parse(JSON.stringify(parentA[i])));
    } else {
      child.push(JSON.parse(JSON.stringify(parentB[i])));
    }
  }
  return child;
};

const blockMutate = (blockChrom, semester, rate) => {
  return blockChrom.map(group => {
    // Verifica a taxa de mutação para o bloco da disciplina inteira
    if (Math.random() > rate) return group;
    if (group.slots.some(s => s.manual)) return group; // Protege overrides manuais

    const mutatedGroup = JSON.parse(JSON.stringify(group));
    
    let randomDay = group.diaObrigatorio ? group.diaObrigatorio : getRandomDaySmart();
    if (!group.podeDividir && randomDay === "Sáb") {
      randomDay = "Seg"; // Disciplina indivisível nunca vai para o sábado
    }

    const shift = randomDay === "Sáb" ? "matutino" : group.turno;
    const maxTempos = getTemposForShift(semester, shift);

    if (!group.podeDividir) {
      // Move o bloco de tempos consecutivos inteiro de uma vez
      const totalTempos = group.slots.length;
      const limiteInicio = Math.max(1, maxTempos - totalTempos + 1);
      const startTempo = Math.floor(Math.random() * limiteInicio) + 1;

      mutatedGroup.slots.forEach((slot, idx) => {
        slot.day = randomDay;
        slot.tempo = startTempo + idx;
      });
    } else {
      // Se pode dividir, altera mantendo a restrição de no máximo 1 tempo no sábado
      let satCount = 0;
      mutatedGroup.slots.forEach(slot => {
        let d = group.diaObrigatorio ? group.diaObrigatorio : getRandomDaySmart();
        if (d === "Sáb" && satCount >= 1) {
          d = "Seg"; 
        }
        if (d === "Sáb") satCount++;

        const currentShift = d === "Sáb" ? "matutino" : group.turno;
        const mT = getTemposForShift(semester, currentShift);
        
        slot.day = d;
        slot.tempo = Math.floor(Math.random() * mT) + 1;
      });
    }

    return mutatedGroup;
  });
};

// =========================================================================
// FÁBRICA DE CROMOSSOMOS (População Inicial Inteligente)
// =========================================================================
const createRandomChromosome = (requiredLessons, semester, manualSlotsMap) => {
  const schedule = [];
  const allocatedSlots = new Set(); 
  const teacherCache = new Map();
  const groups = new Map();
  const saturdaySlotsPerGroup = new Map();

  requiredLessons.forEach(lesson => {
    const key = `${lesson.classId}|${lesson.subjectId}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(lesson);
  });

  groups.forEach((lessons, groupKey) => {
    const firstLesson = lessons[0];
    let allocated = false;
    let attempts = 0;

    let teacherId = null;
    if (teacherCache.has(groupKey)) {
      teacherId = teacherCache.get(groupKey);
    } else if (firstLesson.candidates && firstLesson.candidates.length > 0) {
      teacherId = firstLesson.candidates[Math.floor(Math.random() * firstLesson.candidates.length)];
      teacherCache.set(groupKey, teacherId);
    }

    while (!allocated && attempts < 150) {
      attempts++;
      let randomDay = firstLesson.diaObrigatorio ? firstLesson.diaObrigatorio : getRandomDaySmart();
      
      if (!firstLesson.podeDividir && randomDay === "Sáb") {
        continue; 
      }

      const shift = randomDay === "Sáb" ? "matutino" : firstLesson.turno;
      const maxTempos = getTemposForShift(semester, shift);

      if (!firstLesson.podeDividir) {
        const totalTempos = lessons.length;
        const limiteInicio = Math.max(1, maxTempos - totalTempos + 1);
        const startTempo = Math.floor(Math.random() * limiteInicio) + 1;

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
          allocated = true;
        }
      } else {
        let allTemposAllocated = true;
        const proposedSlots = [];
        const localAllocated = new Set();
        let localSatCount = saturdaySlotsPerGroup.get(groupKey) || 0;

        for (let i = 0; i < lessons.length; i++) {
          let tempoAllocated = false;
          let tempoAttempts = 0;

          while (!tempoAllocated && tempoAttempts < 30) {
            tempoAttempts++;
            let d = firstLesson.diaObrigatorio ? firstLesson.diaObrigatorio : getRandomDaySmart();
            if (d === "Sáb" && localSatCount >= 1) continue; 

            const s = d === "Sáb" ? "matutino" : firstLesson.turno;
            const mT = getTemposForShift(semester, s);
            const t = Math.floor(Math.random() * mT) + 1;

            const slotKey = `${firstLesson.classId}|${d}|${t}`;
            if (!manualSlotsMap.has(slotKey) && !allocatedSlots.has(slotKey) && !localAllocated.has(slotKey)) {
              proposedSlots.push({ lesson: lessons[i], day: d, tempo: t });
              localAllocated.add(slotKey);
              if (d === "Sáb") localSatCount++;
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
          saturdaySlotsPerGroup.set(groupKey, localSatCount);
          allocated = true;
        }
      }
    }

    // Fallback Coerente de Segurança
    if (!allocated) {
      let fallbackSatCount = saturdaySlotsPerGroup.get(groupKey) || 0;
      if (!firstLesson.podeDividir) {
        let d = firstLesson.diaObrigatorio ? firstLesson.diaObrigatorio : getRandomDaySmart();
        if (d === "Sáb") d = "Seg";
        const shift = firstLesson.turno;
        const maxTempos = getTemposForShift(semester, shift);
        const startTempo = Math.floor(Math.random() * Math.max(1, maxTempos - lessons.length + 1)) + 1;

        lessons.forEach((lesson, idx) => {
          schedule.push({ ...lesson, teacherId, day: d, tempo: startTempo + idx, manual: false });
        });
      } else {
        let localTempos = new Set();
        lessons.forEach(lesson => {
          let d = lesson.diaObrigatorio ? lesson.diaObrigatorio : getRandomDaySmart();
          if (d === "Sáb" && fallbackSatCount >= 1) d = "Seg";
          if (d === "Sáb") fallbackSatCount++;

          const shift = d === "Sáb" ? "matutino" : lesson.turno;
          const maxTempos = getTemposForShift(semester, shift);
          let t;
          let att = 0;
          do {
            t = Math.floor(Math.random() * maxTempos) + 1;
            att++;
          } while (localTempos.has(`${d}-${t}`) && att < 10);

          localTempos.add(`${d}-${t}`);
          schedule.push({ ...lesson, teacherId, day: d, tempo: t, manual: false });
        });
        saturdaySlotsPerGroup.set(groupKey, fallbackSatCount);
      }
    }
  });

  return schedule;
};

// =========================================================================
// MOTOR EVOLUTIVO PRINCIPAL (Override Seguro)
// =========================================================================
export const runEvolutionEngine = (requiredLessons, semester, manualSlotsMap, prefsByTeacher) => {
  let population = Array.from({ length: POPULATION_SIZE }, () => {
    const chrom = createRandomChromosome(requiredLessons, semester, manualSlotsMap);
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

      // 💡 INTERCEPTAÇÃO: Transforma em blocos antes de cruzar e mutar
      const blockA = toBlockChromosome(parentA);
      const blockB = toBlockChromosome(parentB);

      let childBlock = blockCrossover(blockA, blockB);
      //childBlock = blockMutate(childBlock, semester, MUTATION_RATE);

      const currentMutationRate = MUTATION_RATE * (1 - (gen / GENERATIONS)); 
      // Na geração 0 será 20%. Na geração 200, será perto de 0%.

      childBlock = blockMutate(childBlock, semester, currentMutationRate);

      // Transforma de volta para o formato plano esperado pelo sistema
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