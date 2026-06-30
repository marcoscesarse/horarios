const ALL_DAYS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const WEEK_DAYS = ["Seg", "Ter", "Qua", "Qui", "Sex"];

/**
 * Verifica se há conflito de horário para uma determinada turma em um slot ocupado.
 */
export const checkConflict = (slot, occupiedSlots) => {
  if (!slot || !slot.day || !slot.tempo) return false;
  const key = `${slot.day}-${slot.tempo}-${slot.classId}`;
  return occupiedSlots.has(key);
};

/**
 * Retorna o número máximo de tempos (aulas) de um turno específico baseado nas configurações do semestre.
 * 💡 Normalizado para aceitar turnos vindos do banco de dados com letras maiúsculas (Ex: "Matutino").
 */
export const getTemposForShift = (semester, shift) => {
  const s = (shift || "").toLowerCase().trim();
  if (!semester) return 4; // Fallback seguro de tempos por turno
  if (s === "matutino") return semester.tempos_manha || 4;
  if (s === "vespertino") return semester.tempos_tarde || 4;
  return semester.tempos_noite || 4;
};

/**
 * Retorna um dia da semana aleatório de forma inteligente, dando preferência aos dias úteis.
 */
export const getRandomDaySmart = () => {
  if (Math.random() > 0.15) return WEEK_DAYS[Math.floor(Math.random() * WEEK_DAYS.length)];
  return ALL_DAYS[Math.floor(Math.random() * ALL_DAYS.length)];
};

/**
 * Valida se um slot de horário está dentro dos limites de tempos configurados para o turno e dia.
 */
export const isValidSlot = (slot, semester) => {
  if (!slot || !slot.day || !slot.tempo) return false;
  const shift = slot.day === "Sáb" ? "matutino" : slot.turno;
  const maxTempos = getTemposForShift(semester, shift);
  return slot.tempo >= 1 && slot.tempo <= maxTempos;
};

/**
 * Operador clássico de cruzamento (Crossover) em ponto de corte único.
 */
export const crossover = (parentA, parentB) => {
  const cutPoint = Math.floor(Math.random() * parentA.length);
  return parentA.map((gene, i) => (i < cutPoint ? { ...gene } : { ...parentB[i] }));
};

/**
 * Operador clássico de mutação pontual por slot.
 */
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