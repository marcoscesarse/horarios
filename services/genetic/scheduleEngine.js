import { getRandomDaySmart, getTemposForShift, crossover, mutate } from './geneticUtils.js';
import { calculateFitness } from './fitnessCalculator.js';

// Configurações internas do motor
const POPULATION_SIZE = 60;   
const GENERATIONS = 150;      
const MUTATION_RATE = 0.15;   
const ELITISM_COUNT = 4;      

const createRandomChromosome = (requiredLessons, semester, manualSlotsMap) => {
  const schedule = [];

  requiredLessons.forEach(lesson => {
    let allocated = false;
    let attempts = 0;

    while (!allocated && attempts < 100) {
      attempts++;
      const randomDay = lesson.diaObrigatorio ? lesson.diaObrigatorio : getRandomDaySmart();
      const shift = randomDay === "Sáb" ? "matutino" : lesson.turno;
      const maxTempos = getTemposForShift(semester, shift);
      const randomTempo = Math.floor(Math.random() * maxTempos) + 1;

      const key = `${lesson.classId}|${randomDay}|${randomTempo}`;
      if (manualSlotsMap.has(key)) {
        const ms = manualSlotsMap.get(key);
        if (ms.SubjectId === lesson.subjectId) {
          schedule.push({ ...lesson, teacherId: ms.TeacherId, day: randomDay, tempo: randomTempo, manual: true });
          allocated = true;
          break;
        }
        continue; 
      }

      const teacherId = lesson.candidates.length > 0 
        ? lesson.candidates[Math.floor(Math.random() * lesson.candidates.length)] 
        : null;

      schedule.push({ ...lesson, teacherId, day: randomDay, tempo: randomTempo, manual: false });
      allocated = true;
    }
  });

  return schedule;
};

export const runEvolutionEngine = (requiredLessons, semester, manualSlotsMap, prefsByTeacher) => {
  // Cria População Inicial
  let population = Array.from({ length: POPULATION_SIZE }, () => {
    const chrom = createRandomChromosome(requiredLessons, semester, manualSlotsMap);
    return { chromosome: chrom, fitness: calculateFitness(chrom, prefsByTeacher) };
  });

  // Loop de Gerações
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
      childChromosome = mutate(childChromosome, semester, MUTATION_RATE);

      nextGeneration.push({ chromosome: childChromosome, fitness: calculateFitness(childChromosome, prefsByTeacher) });
    }
    population = nextGeneration;
  }

  population.sort((a, b) => b.fitness - a.fitness);
  return {
    bestChromosome: population[0].chromosome,
    fitnessScore: population[0].fitness
  };
};