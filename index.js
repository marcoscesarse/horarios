import express from 'express';
import cors from 'cors';
import { sequelize } from './models/index.js'; // Certifique-se de que o caminho est� correto

// Importação das rotas ESM
import semesterRoutes from './routes/semesterRoutes.js';
import teacherRoutes from './routes/teacherRoutes.js';
import scheduleRoutes from './routes/scheduleRoutes.js';
import subjectRoutes from './routes/subjectRoutes.js'; // Importa as rotas de disciplinas
import classRoutes from './routes/classRoutes.js'; // Importa as rotas de turmas
import classSubjectRoutes from './routes/classSubjectRoutes.js'; // Importa as rotas de vinculação de disciplinas a turmas
import courseRoutes from './routes/courseRoutes.js';
import importRouters from './routes/importRoutes.js';

const app = express();

app.use(cors());
app.use(express.json());

// Vinculação dos endpoints da API
app.use('/api/semesters', semesterRoutes);
app.use('/api/teachers', teacherRoutes);
app.use('/api/schedule', scheduleRoutes);
app.use('/api/subjects',subjectRoutes); // Adicione esta linha para as rotas de disciplinas;
app.use('/api/classes', classRoutes); // Adicione esta linha para as rotas de turmas
app.use('/api/classes', classSubjectRoutes); // Adicione esta linha para as rotas de vinculação de disciplinas a turmas
app.use('/api/courses',courseRoutes); // Adicione esta linha para as rotas de cursos
app.use('/api/import',importRouters);

const PORT = process.env.PORT || 3000;

sequelize.sync({ alter: true })
  .then(() => {
    console.log('? Banco de dados local sincronizado e tabelas criadas!');
    
    // Inicia o servidor Express apenas ap�s o banco estar pronto
    const PORT = 3000;
    app.listen(PORT, () => {
      console.log(`?? Servidor Express rodando com sucesso na porta ${PORT}`);
    });
  })
  .catch((error) => {
    console.error('? Erro ao sincronizar o banco de dados:', error);
  });
/* 
app.listen(PORT, () => {
  console.log(`Servidor rodando com sucesso na porta ${PORT}`);
}); */