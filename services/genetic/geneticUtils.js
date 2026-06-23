const ALL_DAYS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const WEEK_DAYS = ["Seg", "Ter", "Qua", "Qui", "Sex"];

export const getTemposForShift = (semester, shift) => {
  if (shift === "matutino") return semester.tempos_manha;
  if (shift === "vespertino") return semester.tempos_tarde;
  return semester.tempos_noite;
};

export const getRandomDaySmart = () => {
  if (Math.random() > 0.15) return WEEK_DAYS[Math.floor(Math.random() * WEEK_DAYS.length)];
  return ALL_DAYS[Math.floor(Math.random() * ALL_DAYS.length)];
};

export const crossover = (parentA, parentB) => {
  const cutPoint = Math.floor(Math.random() * parentA.length);
  return parentA.map((gene, i) => (i < cutPoint ? { ...gene } : { ...parentB[i] }));
};

export const mutate = (chromosome, semester, mutationRate) => {
  return chromosome.map(slot => {
    if (slot.manual || Math.random() > mutationRate) return slot;

    const randomDay = slot.diaObrigatorio ? slot.diaObrigatorio : getRandomDaySmart();
    const shift = randomDay === "Sáb" ? "matutino" : slot.turno;
    const maxTempos = getTemposForShift(semester, shift);
    const randomTempo = Math.floor(Math.random() * maxTempos) + 1;

    return { ...slot, day: randomDay, tempo: randomTempo };
  });
};