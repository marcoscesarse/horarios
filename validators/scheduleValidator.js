import { z } from 'zod';

// Este esquema valida que o corpo (body) da requisição DEVE ter um semester_id no formato UUID
export const generateScheduleSchema = z.object({
  body: z.object({
    semester_id: z.string().uuid("O ID do semestre fornecido não é um UUID válido.")
  })
});