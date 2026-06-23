import express from 'express';
import cors from 'cors';

// Importação das rotas ESM
import semesterRoutes from './routes/semesterRoutes.js';
import teacherRoutes from './routes/teacherRoutes.js';
import scheduleRoutes from './routes/scheduleRoutes.js';

const app = express();

app.use(cors());
app.use(express.json());

// Vinculação dos endpoints da API
app.use('/api/semesters', semesterRoutes);
app.use('/api/teachers', teacherRoutes);
app.use('/api/schedules', scheduleRoutes);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Servidor rodando com sucesso na porta ${PORT}`);
});