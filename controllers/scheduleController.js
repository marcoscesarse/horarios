import { sequelize } from '../models/index.js';
import { runGeneticScheduleAlgorithm } from '../services/scheduleService.js';
import { generateScheduleSchema } from '../validators/scheduleValidator.js';

export const generateSchedule = async (req, res) => {
  // Abre a transação para garantir consistência de dados
  
  try {
      
      const validator = generateScheduleSchema.parse({body : req.body});
      const { semester_id } = validator.body;
      const transaction = await sequelize.transaction();
    
    const transaction = await sequelize.transaction();
    try {
      const result = await runGeneticScheduleAlgorithm(semester_id, transaction);
      await transaction.commit();

      return res.status(200).json({
        message: "Grade horária gerada com sucesso!",
        data: result
      });
    } catch (error) {
      await transaction.rollback();
      throw error; 
    }

  } catch (error) {
    // Se algo falhar na IA ou no banco, desfaz qualquer alteração residual
    await transaction.rollback();
    console.error("Erro no fluxo do controlador de horários:", error);
    
    return res.status(500).json({ 
      error: "Erro interno no servidor ao computar a grade horária.",
      details: error.message 
    });
  }
};