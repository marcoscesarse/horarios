import { sequelize } from '../models/index.js';
import { 
  Semester, 
  Teacher, 
  TeacherPreference, 
  Subject, 
  Class, Course,
  ScheduleSlot 
} from '../models/index.js';
import { runGeneticScheduleAlgorithm } from '../services/scheduleService.js';

// Endpoint para buscar a grade atual de um semestre (para renderizar na tela)
export const getScheduleBySemester = async (req, res) => {
  try {
    const { semesterId } = req.params;

    const slots = await ScheduleSlot.findAll({
      where: { SemesterId: semesterId },
      include: [
        { model: Class , include : [ {model : Course}]},
        { model: Teacher, attributes: ['id', 'name'] },
        { model: Subject, attributes: ['id', 'nome', 'codigo'] }
      ],
      order: [
        ['dia', 'ASC'],
        ['tempo', 'ASC']
      ]
    });

    return res.status(200).json(slots);
  } catch (error) {
    console.error('Erro ao buscar grade horária:', error);
    return res.status(500).json({ error: 'Erro ao buscar grade horária.' });
  }
};

export const generateSchedule = async (req, res) => {
  // Gerencia o fluxo usando transações gerenciadas para evitar dados corrompidos se houver falhas
  const transaction = await sequelize.transaction();
  try {
    const { semesterId } = req.params;

    // Dispara o algoritmo genético do ScheduleService passando a transaction
    const result = await runGeneticScheduleAlgorithm(semesterId, transaction);

    await transaction.commit();
    return res.status(200).json({ 
      message: 'Grade horária gerada com sucesso pelo Algoritmo Genético!',
      data: result 
    });
  } catch (error) {
    await transaction.rollback();
    console.error('Erro ao executar algoritmo genético:', error);
    return res.status(500).json({ error: error.message || 'Erro interno no algoritmo genético.' });
  }
};

export const updateSlots = async(req,res) => {
 try {
   const {id} = req.params;
   //const {dia, tempo, TeacherId, manual_override} = req.body;
   const {dia, tempo, TeacherId} = req.body;
   
   const slot = await ScheduleSlot.findByPk(id);
 
   if (!slot){
     return res.status(404).json({error: "Slot não encontrado"});
   }

  // se eu apenas mudei o professor
  if(TeacherId !== slot.TeacherId){
    const slots = await ScheduleSlot.findAll({
      where : {
        TeacherId : slot.TeacherId,
        SubjectId : slot.SubjectId,
        ClassId : slot.ClassId,
      }
      });
      slots.map(async (slot1) => {
        await slot1.update({TeacherId});
      });
  }else{
    //await slot.update({tempo, TeacherId, manual_override, dia});
    await slot.update({tempo, TeacherId, dia});
  }

 
   return res.status(200).json(slot);
 } catch (error) {
  return res.status(500).json({error : "Erro interno ao atualizar slot"});
 }

};