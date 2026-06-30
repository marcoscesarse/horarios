import fs from 'fs';
import csv from 'csv-parser';
import { Subject, Teacher } from '../models/index.js';

// =========================================================================
// IMPORTAÇÃO DE DISCIPLINAS GLOBAIS
// =========================================================================
export const importSubjectsCSV = async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Nenhum arquivo CSV enviado.' });
  }

  const results = [];
  const filePath = req.file.path;

  fs.createReadStream(filePath)
    .pipe(csv({ mapHeaders: ({ header }) => header.trim().toLowerCase() })) // Normaliza os cabeçalhos para minúsculo
    .on('data', (data) => results.push(data))
    .on('end', async () => {
      try {
        let criados = 0;
        let erros = 0;

        for (const row of results) {
          // Espera as colunas 'nome' e 'codigo' no arquivo CSV
          const nome = row.nome || row.name;
          const codigo = row.codigo || row.code;

          if (nome && codigo) {
            try {
              // findOrCreate evita quebrar o loop caso uma sigla já exista
              await Subject.findOrCreate({
                where: { codigo: codigo.trim().toUpperCase() },
                defaults: { nome: nome.trim() , AccountId: req.user.id } // Vincula ao usuário logado
              });
              criados++;
            } catch (err) {
              erros++;
            }
          } else {
            erros++;
          }
        }

        // Remove o arquivo temporário da pasta uploads após o processamento
        fs.unlinkSync(filePath);

        return res.status(200).json({
          message: 'Processamento concluído!',
          totalLinhas: results.length,
          importadosComSucesso: criados,
          falhas: erros
        });
      } catch (error) {
        console.error(error);
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
        return res.status(500).json({ error: 'Erro ao processar inserção no banco de dados.' });
      }
    })
    .on('error', (err) => {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      return res.status(500).json({ error: 'Erro ao ler arquivo CSV.' });
    });
};

// =========================================================================
// IMPORTAÇÃO DE PROFESSORES
// =========================================================================
export const importTeachersCSV = async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Nenhum arquivo CSV enviado.' });

  const { semesterId } = req.query; // Se os professores já nascerem atrelados a um semestre ativo
  const results = [];
  const filePath = req.file.path;

  fs.createReadStream(filePath)
    .pipe(csv({ mapHeaders: ({ header }) => header.trim().toLowerCase() }))
    .on('data', (data) => results.push(data))
    .on('end', async () => {
      try {
        let criados = 0;
        
        for (const row of results) {
          const name = row.name || row.nome;
          const email = row.email || row.e-mail;
          if (name) {
            await Teacher.create({
              name: name.trim(),
              email: email.trim(),
              SemesterId: semesterId || null // Vincula se o ID foi repassado
            });
            criados++;
          }
        }

        fs.unlinkSync(filePath);
        return res.status(200).json({ message: 'Professores importados!', total: criados });
      } catch (error) {
        console.error(error);
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
        return res.status(500).json({ error: 'Erro ao salvar professores.' });
      }
    });
};