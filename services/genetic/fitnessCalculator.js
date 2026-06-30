export const calculateFitness = (chromosome, prefsByTeacher) => {
  let fitness = 0;
  let penalty = 0;
  let reward = 0;

  if (chromosome.length === 0) console.warn("ALERTA: Cromossomo vazio recebido!");

  const classSlots = new Set();      
  const teacherSlots = new Set();    
  const teacherDaysAllocated = new Map(); 
  const subjectDistribution = new Map();
  const saturdaySlotsCountMap = new Map(); // key: classId|subjectId -> quantidade no sábado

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

    if (slot.day === "Sáb") {
      if (!slot.podeDividir) {
        // ❌ ERRO GRAVE: Disciplina em bloco/indivisível jogada no Sábado
        penalty += 80000; 
      } else {
        // Para disciplinas que PODEM dividir, checa o teto de no máximo 1 horário
        const satGroupKey = `${slot.classId}|${slot.subjectId}`;
        const currentSatSlots = saturdaySlotsCountMap.get(satGroupKey) || 0;
        
        if (currentSatSlots >= 1) {
          // ❌ ERRO GRAVE: Mais de um horário da mesma matéria divisível no Sábado
          penalty += 40000; 
        }
        saturdaySlotsCountMap.set(satGroupKey, currentSatSlots + 1);
      }
    }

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

  // Análise de agrupamentos (Aulas geminadas/blocos E Professor Único)
  subjectDistribution.forEach((slots) => {
    const firstSlot = slots[0];
    const daysAllocated = new Map();
    
    // 💡 NOVO: Rastreador de professores para essa matéria específica
    const uniqueTeachers = new Set(); 

    slots.forEach(s => {
      if (!daysAllocated.has(s.day)) daysAllocated.set(s.day, []);
      daysAllocated.get(s.day).push(s.tempo);

      if (s.teacherId) uniqueTeachers.add(s.teacherId); // Registra quem está dando o tempo de aula
    });
    
    // 💡 REGRA DE OURO 1: Um professor exclusivo por disciplina na mesma turma!
    if (uniqueTeachers.size > 1) {
      // Penalidade colossal. O motor será forçado a matar esse cromossomo.
      penalty += (uniqueTeachers.size - 1) * 60000; 
    }

    const totalDiasDiferentes = daysAllocated.size;

    if (!firstSlot.podeDividir) {
      // 💡 REGRA DE OURO 2: A quebra de bloco deve ter peso muito maior que uma colisão (1000)
      if (totalDiasDiferentes > 1) {
        penalty += (totalDiasDiferentes - 1) * 40000; // Antes era 900
      }
      
      // Avaliação de "buracos" na aula geminada (ex: aula no 1º e 3º tempo, pulando o 2º)
      daysAllocated.forEach((tempos) => {
        tempos.sort((a, b) => a - b);
        for (let i = 0; i < tempos.length - 1; i++) {
          if (tempos[i+1] !== tempos[i] + 1) penalty += 25000; // Antes era 600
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