export const calculateFitness = (chromosome, prefsByTeacher) => {
  let penalty = 0;
  let reward = 0;

  const classSlots = new Set();      
  const teacherSlots = new Set();    
  const teacherDaysAllocated = new Map(); 
  const subjectDistribution = new Map();

  chromosome.forEach(slot => {
    const cKey = `${slot.classId}|${slot.day}|${slot.tempo}`;
    const tKey = slot.teacherId ? `${slot.teacherId}|${slot.day}|${slot.tempo}` : null;

    // Colisão de turmas no mesmo horário
    if (classSlots.has(cKey)) penalty += 1000; 
    else classSlots.add(cKey);

    // Colisão de professores no mesmo horário
    if (tKey) {
      if (teacherSlots.has(tKey)) penalty += 1000; 
      else teacherSlots.add(tKey);
      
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

    // Preferências de dias do professor
    if (slot.teacherId) {
      const pref = prefsByTeacher.get(slot.teacherId);
      if (pref && pref.dias && pref.dias.length > 0) {
        if (pref.dias.includes(slot.day)) reward += 15;
        else penalty += 50;
      }
    } else {
      penalty += 200; // Penalidade se a matéria ficou sem professor
    }
  });

  // Análise de agrupamentos (Aulas geminadas/blocos)
  subjectDistribution.forEach((slots) => {
    const firstSlot = slots[0];
    const daysAllocated = new Map();
    slots.forEach(s => {
      if (!daysAllocated.has(s.day)) daysAllocated.set(s.day, []);
      daysAllocated.get(s.day).push(s.tempo);
    });

    const totalDiasDiferentes = daysAllocated.size;

    if (!firstSlot.podeDividir) {
      if (totalDiasDiferentes > 1) penalty += (totalDiasDiferentes - 1) * 900; 
      daysAllocated.forEach((tempos) => {
        tempos.sort((a, b) => a - b);
        for (let i = 0; i < tempos.length - 1; i++) {
          if (tempos[i+1] !== tempos[i] + 1) penalty += 600; 
        }
      });
    } else {
      if (totalDiasDiferentes > 1) reward += 100; 
    }
  });

  // Teto de Dias Úteis Semanais do Professor
  teacherDaysAllocated.forEach((daysSet, teacherId) => {
    const pref = prefsByTeacher.get(teacherId);
    const maxDiasTrabalho = pref ? pref.aulas_max : 6; 
    const totalDiasAlocados = daysSet.size;

    if (totalDiasAlocados > maxDiasTrabalho) {
      penalty += (totalDiasAlocados - maxDiasTrabalho) * 500; 
    } else {
      reward += 50; 
    }
  });

  return reward - penalty;
};