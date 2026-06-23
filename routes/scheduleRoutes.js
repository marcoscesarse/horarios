import express from 'express';
// Importamos o controller com o algoritmo genético que criamos nos passos anteriores
import { generateScheduleGeneticAdvancedV2 } from '../controllers/scheduleController.js';

const router = express.Router();

// POST /api/schedules/generate
router.post('/generate', generateScheduleGeneticAdvancedV2);

export default router;