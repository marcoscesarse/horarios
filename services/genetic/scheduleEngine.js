import { getRandomDaySmart, getTemposForShift, isValidSlot, checkConflict } from './geneticUtils.js';
import { calculateFitness } from './fitnessCalculator.js';

// Configurações otimizadas do motor para convergência estável
const POPULATION_SIZE = 80;
const GENERATIONS = 200;
const MUTATION_RATE = 0.20;
const ELITISM_COUNT = 6;
const GREEDY_SEED_RATIO = 0.10;

// Utilidade de clonagem profunda segura
const safeClone = (obj) => JSON.parse(JSON.stringify(obj, (key, value) => (value === undefined ? null : value)));

// 💡 Função utilitária para garantir a correta interpretação de booleanos (evita falsos-positivos de "false" string)
const parseBool = (val) => {
  if (val === undefined || val === null) return false;
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val === 1;
  if (typeof val === 'string') {
    const s = val.toLowerCase().trim();
    return s === 'true' || s === '1';
  }
  return false;
};

// 💡 Normalizador dinâmico para extrair propriedades de forma profunda e segura das tabelas pivôs do Sequelize
const extractLessonProps = (lesson) => {
  const cs = lesson.CourseSubject || lesson.courseSubject || lesson.Subject?.CourseSubject || {};
  
  const isExclusiva = parseBool(lesson.isExclusiva) || 
                      parseBool(lesson.is_exclusiva) || 
                      parseBool(cs.isExclusiva) || 
                      parseBool(cs.is_exclusiva) ||
                      parseBool(cs.dataValues?.is_exclusiva) ||
                      parseBool(cs.dataValues?.isExclusiva) ||
                      parseBool(lesson.dataValues?.is_exclusiva) ||
                      parseBool(lesson.dataValues?.isExclusiva) ||
                      false;
                      
  const diaObrigatorio = lesson.diaObrigatorio || 
                         lesson.dia_obrigatorio || 
                         cs.diaObrigatorio || 
                         cs.dia_obrigatorio || 
                         cs.dataValues?.dia_obrigatorio ||
                         cs.dataValues?.diaObrigatorio ||
                         lesson.dataValues?.dia_obrigatorio ||
                         lesson.dataValues?.diaObrigatorio ||
                         null;
                         
  const tempo_inicio = lesson.tempo_inicio || 
                       lesson.tempoInicio || 
                       cs.tempo_inicio || 
                       cs.tempoInicio || 
                       cs.dataValues?.tempo_inicio ||
                       cs.dataValues?.tempoInicio ||
                       lesson.dataValues?.tempo_inicio ||
                       lesson.dataValues?.tempoInicio ||
                       null;
                       
  const podeDividir = parseBool(lesson.podeDividir) || 
                      parseBool(lesson.pode_dividir) || 
                      parseBool(cs.podeDividir) || 
                      parseBool(cs.pode_dividir) ||
                      parseBool(cs.dataValues?.pode_dividir) ||
                      parseBool(cs.dataValues?.podeDividir) ||
                      parseBool(lesson.dataValues?.pode_dividir) ||
                      parseBool(lesson.dataValues?.podeDividir) ||
                      false;

  return {
    ...lesson,
    isExclusiva,
    diaObrigatorio,
    tempo_inicio,
    podeDividir
  };
};

// =========================================================================
// AUXILIARES DE CONVERSÃO DE FORMATO (Flat <-> Bloco)
// =========================================================================
const toBlockChromosome = (flatChrom) => {
  const map = new Map();
  flatChrom.forEach(slot => {
    const normalized = extractLessonProps(slot);
    const key = `${normalized.classId}|${normalized.subjectId}`;
    if (!map.has(key)) {
      map.set(key, {
        groupKey: key,
        classId: normalized.classId,
        subjectId: normalized.subjectId,
        podeDividir: normalized.podeDividir,
        diaObrigatorio: normalized.diaObrigatorio,
        turno: normalized.turno,
        teacherId: normalized.teacherId || null,
        isExclusiva: normalized.isExclusiva,
        slots: []
      });
    }
    map.get(key).slots.push(normalized);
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
// OPERADORES EVOLUTIVOS (Crossover e Mutação de Bloco Seguros)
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
    
    // 💡 PROTEÇÃO: Nunca muta aulas manuais, vazias, com dias obrigatórios ou exclusivas
    if (group.slots.some(s => s.manual || s.day === null)) return group; 
    if (group.diaObrigatorio || group.isExclusiva) return group;

    const mutatedGroup = safeClone(group);
    let randomDay = getRandomDaySmart();
    if (!group.podeDividir && randomDay === "Sáb") randomDay = "Seg"; 

    const shift = randomDay === "Sáb" ? "matutino" : group.turno;
    const maxTempos = getTemposForShift(semester, shift);

    if (!group.podeDividir) {
      const totalTempos = group.slots.length;
      if (totalTempos > maxTempos) return mutatedGroup;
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
// LÓGICA DE ALOCAÇÃO DO CROMOSSOMO (Fase 1: Rígidas | Fase 2: Flexíveis)
// =========================================================================
const createChromosome = (requiredLessons, semester, manualSlotsMap, isGreedy = false) => {
  const schedule = [];
  const allocatedSlots = new Set(); 
  const teacherCache = new Map();
  const groups = new Map();
  
  // Map associando "turma|dia" ao ID da disciplina dona da exclusividade
  const exclusiveDaysPerClass = new Map();

  // Saneamento e Normalização Inicial de todas as aulas recebidas
  const normalizedLessons = requiredLessons.map(extractLessonProps);

  // 1. Identifica dias bloqueados por exclusividade inseridos manualmente pelo coordenador
  if (manualSlotsMap && manualSlotsMap.size > 0) {
    for (const val of manualSlotsMap.values()) {
       const isExcl = parseBool(val.isExclusiva) || parseBool(val.is_exclusiva);
       if (isExcl) {
          const cid = val.ClassId || val.classId;
          const subId = val.SubjectId || val.subjectId;
          const dayVal = val.dia || val.day;
          if (cid && dayVal && subId) {
            exclusiveDaysPerClass.set(`${cid}|${dayVal}`, subId);
          }
       }
    }
  }

  // Agrupa as aulas flat em grupos de Matriz Disciplina/Turma
  normalizedLessons.forEach(lesson => {
    const key = `${lesson.classId}|${lesson.subjectId}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(lesson);
  });

  const groupsArray = Array.from(groups.values());
  const rigidGroups = [];
  const flexibleGroups = [];

  // 2. PARTIÇÃO PURA DE DUAS FASES: Separa grupos que possuem restrições dos livres de forma determinística
  groupsArray.forEach(group => {
    const first = group[0];
    const hasConstraint = (first.diaObrigatorio || first.isExclusiva || first.tempo_inicio);
    if (hasConstraint) {
      rigidGroups.push(group);
    } else {
      flexibleGroups.push(group);
    }
  });

  // Fase 1: Ordena e processa as rígidas (Maior prioridade primeiro: Exclusivas vêm antes de tudo!)
  rigidGroups.sort((a, b) => {
    const fA = a[0]; const fB = b[0];
    let scoreA = (fA.isExclusiva ? 1000 : 0) + (fA.diaObrigatorio ? 100 : 0) + (fA.tempo_inicio ? 10 : 0);
    let scoreB = (fB.isExclusiva ? 1000 : 0) + (fB.diaObrigatorio ? 100 : 0) + (fB.tempo_inicio ? 10 : 0);
    return scoreB - scoreA;
  });

  // Fase 2: Ordena as flexíveis
  if (isGreedy) {
    flexibleGroups.sort((a, b) => b.length - a.length);
  } else {
    for (let i = flexibleGroups.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [flexibleGroups[i], flexibleGroups[j]] = [flexibleGroups[j], flexibleGroups[i]];
    }
  }

  // Une os grupos para o fluxo de processamento de alocação (Rígidos primeiro, garantindo espaço livre)
  const sortedGroups = [...rigidGroups, ...flexibleGroups];

  sortedGroups.forEach((lessons) => {
    const first = lessons[0];
    const groupKey = `${first.classId}|${first.subjectId}`;
    let allocated = false;

    const diaObrigatorio = first.diaObrigatorio;
    const isExclusiva = first.isExclusiva;
    const tempo_inicio = first.tempo_inicio;
    const podeDividir = first.podeDividir;

    // Gerenciamento de Docentes Candidatos
    let currentTeacherId = first.teacherId || null;
    if (!currentTeacherId) {
      if (teacherCache.has(groupKey)) {
        currentTeacherId = teacherCache.get(groupKey);
      } else if (first.candidates && first.candidates.length > 0) {
        currentTeacherId = first.candidates[Math.floor(Math.random() * first.candidates.length)];
        teacherCache.set(groupKey, currentTeacherId);
      }
    }

    // 💡 SOLUÇÃO: Isolamento total para "Dia Fixo". Ele faz a varredura linear determinística.
    if (diaObrigatorio) {
        const shift = diaObrigatorio === "Sáb" ? "matutino" : first.turno;
        const maxT = getTemposForShift(semester, shift);
        const fitLength = Math.min(lessons.length, maxT);
        
        if (fitLength > 0) {
            let blockValid = false;
            let chosenStart = 1;

            if (!podeDividir || isExclusiva) {
                // Tenta encaixar as aulas grudadas (em bloco) dentro do dia fixo
                const startLimit = tempo_inicio ? tempo_inicio : 1;
                const endLimit = tempo_inicio ? tempo_inicio : (maxT - fitLength + 1);
                
                for (let startTry = startLimit; startTry <= endLimit; startTry++) {
                    let currentTryValid = true;

                    // 1. O dia foi reservado por outra matéria exclusiva?
                    if (exclusiveDaysPerClass.has(`${first.classId}|${diaObrigatorio}`)) {
                        const exclusiveSubId = exclusiveDaysPerClass.get(`${first.classId}|${diaObrigatorio}`);
                        if (exclusiveSubId !== first.subjectId) {
                            currentTryValid = false;
                        }
                    }

                    // 2. Se esta for exclusiva, não tolera concorrência manual/aleatória no dia
                    if (currentTryValid && isExclusiva) {
                        let dayIsDirty = false;
                        if (manualSlotsMap && manualSlotsMap.size > 0) {
                          for (const [slotKey, val] of manualSlotsMap.entries()) {
                            const parts = slotKey.split('|');
                            if (parts[0] === first.classId && parts[1] === diaObrigatorio) {
                              const mSubId = val.SubjectId || val.subjectId;
                              if (mSubId !== first.subjectId) {
                                dayIsDirty = true;
                                break;
                              }
                            }
                          }
                        }
                        if (!dayIsDirty) {
                          dayIsDirty = schedule.some(s => s.classId === first.classId && s.day === diaObrigatorio && s.subjectId !== first.subjectId);
                        }
                        if (dayIsDirty) currentTryValid = false;
                    }

                    // 3. Verifica choque mecânico exato de horários e sobreposições 
                    if (currentTryValid) {
                        for (let i = 0; i < fitLength; i++) {
                            const slotKey = `${first.classId}|${diaObrigatorio}|${startTry + i}`;
                            if (manualSlotsMap.has(slotKey) || allocatedSlots.has(slotKey)) {
                                currentTryValid = false;
                                break;
                            }
                        }
                    }

                    if (currentTryValid) {
                        blockValid = true;
                        chosenStart = startTry;
                        break;
                    }
                }

                // Efetua a alocação matemática perfeita
                if (blockValid) {
                    for (let i = 0; i < fitLength; i++) {
                        const l = lessons[i];
                        allocatedSlots.add(`${first.classId}|${diaObrigatorio}|${chosenStart + i}`);
                        schedule.push({ ...l, teacherId: currentTeacherId, day: diaObrigatorio, tempo: chosenStart + i, manual: false });
                    }
                    for (let i = fitLength; i < lessons.length; i++) {
                        schedule.push({ ...lessons[i], teacherId: currentTeacherId || null, day: null, tempo: null, manual: false });
                    }
                    if (isExclusiva) exclusiveDaysPerClass.set(`${first.classId}|${diaObrigatorio}`, first.subjectId);
                    allocated = true;
                }
            } else {
                // A disciplina permite ser separada, mas DEVE ocorrer no mesmo dia fixo
                let canUseDay = true;
                if (exclusiveDaysPerClass.has(`${first.classId}|${diaObrigatorio}`)) {
                    const exclusiveSubId = exclusiveDaysPerClass.get(`${first.classId}|${diaObrigatorio}`);
                    if (exclusiveSubId !== first.subjectId) {
                        canUseDay = false;
                    }
                }

                if (canUseDay) {
                    let availableTempos = [];
                    for (let t = 1; t <= maxT; t++) {
                        const slotKey = `${first.classId}|${diaObrigatorio}|${t}`;
                        if (!manualSlotsMap.has(slotKey) && !allocatedSlots.has(slotKey)) {
                            availableTempos.push(t);
                        }
                    }

                    let proposedSlots = [];
                    let allTemposAllocated = true;

                    if (tempo_inicio) {
                        if (availableTempos.includes(tempo_inicio)) {
                            proposedSlots.push({ lesson: lessons[0], day: diaObrigatorio, tempo: tempo_inicio });
                            availableTempos = availableTempos.filter(t => t !== tempo_inicio);
                        } else {
                            allTemposAllocated = false;
                        }
                    }

                    if (allTemposAllocated) {
                        const remainingLessons = tempo_inicio ? lessons.slice(1) : lessons;
                        if (availableTempos.length >= remainingLessons.length) {
                            remainingLessons.forEach((l, idx) => {
                                proposedSlots.push({ lesson: l, day: diaObrigatorio, tempo: availableTempos[idx] });
                            });
                            
                            proposedSlots.forEach(p => {
                                allocatedSlots.add(`${first.classId}|${p.day}|${p.tempo}`);
                                schedule.push({ ...p.lesson, teacherId: currentTeacherId, day: p.day, tempo: p.tempo, manual: false });
                            });
                            if (isExclusiva) exclusiveDaysPerClass.set(`${first.classId}|${diaObrigatorio}`, first.subjectId);
                            allocated = true;
                        }
                    }
                }
            }
        }
    } else {
        // 💡 Lógica Aleatória para as disciplinas FLEXÍVEIS (que não possuem dia fixo)
        let attempts = 0;
        const maxAttempts = 200;

        while (!allocated && attempts < maxAttempts) {
          attempts++;
          const day = getRandomDaySmart();
          
          if (exclusiveDaysPerClass.has(`${first.classId}|${day}`)) {
            const exclusiveSubId = exclusiveDaysPerClass.get(`${first.classId}|${day}`);
            if (exclusiveSubId !== first.subjectId) {
              continue; 
            }
          }

          if (isExclusiva) {
            let dayIsDirty = false;
            if (manualSlotsMap && manualSlotsMap.size > 0) {
              for (const [slotKey, val] of manualSlotsMap.entries()) {
                const parts = slotKey.split('|');
                if (parts[0] === first.classId && parts[1] === day) {
                  const mSubId = val.SubjectId || val.subjectId;
                  if (mSubId !== first.subjectId) {
                    dayIsDirty = true;
                    break;
                  }
                }
              }
            }
            if (!dayIsDirty) {
              dayIsDirty = schedule.some(s => s.classId === first.classId && s.day === day && s.subjectId !== first.subjectId);
            }
            if (dayIsDirty) {
              continue; 
            }
          }

          if (!podeDividir && day === "Sáb") continue; 

          const shift = day === "Sáb" ? "matutino" : first.turno;
          const maxT = getTemposForShift(semester, shift);

          if (!podeDividir || isExclusiva) {
            const fitLength = Math.min(lessons.length, maxT);
            if (fitLength <= 0) continue;

            const start = tempo_inicio || (Math.floor(Math.random() * Math.max(1, maxT - fitLength + 1)) + 1);
            if (start + fitLength - 1 > maxT) continue;

            let blockValid = true;
            for (let i = 0; i < fitLength; i++) {
              const slotKey = `${first.classId}|${day}|${start + i}`;
              if (manualSlotsMap.has(slotKey) || allocatedSlots.has(slotKey)) {
                blockValid = false;
                break;
              }
            }

            if (blockValid) {
              for (let i = 0; i < fitLength; i++) {
                const l = lessons[i];
                allocatedSlots.add(`${first.classId}|${day}|${start + i}`);
                schedule.push({ ...l, teacherId: currentTeacherId, day, tempo: start + i, manual: false });
              }
              for (let i = fitLength; i < lessons.length; i++) {
                schedule.push({ ...lessons[i], teacherId: currentTeacherId || null, day: null, tempo: null, manual: false });
              }
              if (isExclusiva) exclusiveDaysPerClass.set(`${first.classId}|${day}`, first.subjectId);
              allocated = true;
            }
          } else {
            let allTemposAllocated = true;
            const proposedSlots = [];
            const localAllocated = new Set();
            
            for (let i = 0; i < lessons.length; i++) {
              let tempoAllocated = false;
              let tempoAttempts = 0;

              while (!tempoAllocated && tempoAttempts < 50) {
                tempoAttempts++;
                let d = getRandomDaySmart();
                
                if (exclusiveDaysPerClass.has(`${first.classId}|${d}`)) {
                  const exclusiveSubId = exclusiveDaysPerClass.get(`${first.classId}|${d}`);
                  if (exclusiveSubId !== first.subjectId) {
                    continue; 
                  }
                }

                const s = d === "Sáb" ? "matutino" : first.turno;
                const mT = getTemposForShift(semester, s);
                const t = (tempo_inicio && i === 0) ? tempo_inicio : (Math.floor(Math.random() * mT) + 1);

                const slotKey = `${first.classId}|${d}|${t}`;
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
                allocatedSlots.add(`${first.classId}|${p.day}|${p.tempo}`);
                schedule.push({ ...p.lesson, teacherId: currentTeacherId, day: p.day, tempo: p.tempo, manual: false });
              });
              if (isExclusiva) exclusiveDaysPerClass.set(`${first.classId}|${proposedSlots[0].day}`, first.subjectId);
              allocated = true;
            }
          }
        }
    }

    // DESCARTE SEGURO: Se não couber de forma alguma
    if (!allocated) {
      lessons.forEach(l => {
        schedule.push({ ...l, teacherId: currentTeacherId || null, day: null, tempo: null, manual: false });
      });
    }
  });

  return schedule;
};

// =========================================================================
// ENHANCED FITNESS (Garante que crossovers/mutações ilegais sejam punidos)
// =========================================================================
const getEnhancedFitness = (chrom, prefsByTeacher) => {
  let score = calculateFitness(chrom, prefsByTeacher);
  
  const classDays = new Map();
  const exclusiveClasses = new Map();
  
  chrom.forEach(slot => {
    if (!slot.day || !slot.tempo) return;
    
    const normalized = extractLessonProps(slot);
    const key = `${normalized.classId}|${normalized.day}`;
    if (!classDays.has(key)) {
      classDays.set(key, new Set());
    }
    classDays.get(key).add(normalized.subjectId);
    
    if (normalized.isExclusiva) {
      if (!exclusiveClasses.has(key)) {
        exclusiveClasses.set(key, new Set());
      }
      exclusiveClasses.get(key).add(normalized.subjectId);
    }
  });
  
  // Aplica penalidades extremas para manter a integridade dos dias exclusivos
  for (const [key, subjects] of classDays.entries()) {
    const exclusiveSubs = exclusiveClasses.get(key);
    if (exclusiveSubs && exclusiveSubs.size > 0) {
      // Se houver mais de uma matéria num dia exclusivo
      if (subjects.size > 1) {
        score -= 150000 * (subjects.size - 1);
      }
      // Se duas matérias exclusivas tentarem compartilhar o mesmo dia
      if (exclusiveSubs.size > 1) {
        score -= 300000 * (exclusiveSubs.size - 1);
      }
    }
  }
  
  return score;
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

  // 2. RECONSTRUÇÃO: Subtrai a carga horária manual para impedir duplicados
  const processedLessons = [];
  const removedCounters = new Map();

  requiredLessons.forEach(lesson => {
    const normalized = extractLessonProps(lesson);
    const mKey = `${normalized.classId}|${normalized.subjectId}`;
    const manualData = manualCountMap.get(mKey);

    if (manualData) {
      const alreadyRemoved = removedCounters.get(mKey) || 0;
      if (alreadyRemoved < manualData.count) {
        // A aula já está na grade manualmente, descontamos da fila de automação
        removedCounters.set(mKey, alreadyRemoved + 1);
      } else {
        // Aula remanescente. Forçamos o professor manual nela para manter consistência
        const updatedLesson = { ...normalized };
        if (manualData.teacherIds.size > 0) {
           updatedLesson.teacherId = Array.from(manualData.teacherIds)[0];
        }
        processedLessons.push(updatedLesson);
      }
    } else {
      processedLessons.push(normalized);
    }
  });

  const greedySeedCount = Math.max(1, Math.ceil(POPULATION_SIZE * GREEDY_SEED_RATIO));

  // 3. INICIALIZAÇÃO DA POPULAÇÃO EVOLUTIVA
  let population = Array.from({ length: POPULATION_SIZE }, (_, idx) => {
    const chrom = createChromosome(processedLessons, semester, manualSlotsMap, idx < greedySeedCount);
    return { chromosome: chrom, fitness: getEnhancedFitness(chrom, prefsByTeacher) };
  });

  // 4. LOOP EVOLUTIVO DE REPRODUÇÃO E MUTÇÃO
  for (let gen = 0; gen < GENERATIONS; gen++) {
    population.sort((a, b) => b.fitness - a.fitness);
    const nextGeneration = [];

    // Preserva a Elite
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
        fitness: getEnhancedFitness(childChromosome, prefsByTeacher) 
      });
    }
    population = nextGeneration;
  }

  // 5. SELEÇÃO DA MELHOR GRADE ENCONTRADA
  population.sort((a, b) => b.fitness - a.fitness);
  
  return {
    bestChromosome: population[0].chromosome,
    fitnessScore: population[0].fitness
  };
};