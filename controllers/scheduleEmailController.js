import nodemailer from 'nodemailer';
import { ScheduleSlot, Class, Teacher, Subject, Course } from '../models/index.js'; // Ajuste o path dos models conforme o projeto

// // Configuração do Transportador do nodemailer (ex: usando Gmail, Outlook ou SMTP institucional)
// const transporter = nodemailer.createTransport({
//   host: process.env.SMTP_HOST || "smtp.gmail.com",
//   port: parseInt(process.env.SMTP_PORT || "587"),
//   secure: false, // true para porta 465, false para outras portas como 587
//   auth: {
//     user: process.env.SMTP_USER || "marcos.cesar.se@gmail.com",
//     pass: process.env.SMTP_PASS || "WHA2026hat##"
//   }
// });


const transporter = nodemailer.createTransport({
    service: 'gmail', // Serviço de email (ex: Gmail, Outlook, etc.)
    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS 
    }
})

// Helper para desenhar a tabela HTML de horários do professor
const buildTeacherScheduleHTML = (teacherName, slots) => {
  const dias = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  
  // Mapeia os tempos ativos para desenhar na tabela (vamos assumir de 1 a 5 tempos)
  const maxTempos = Math.max(...slots.map(s => s.tempo), 4);
  const temposArray = Array.from({ length: maxTempos }, (_, i) => i + 1);

  // Agrupa slots por [Dia][Tempo]
  const matrix = {};
  slots.forEach(slot => {
    if (!matrix[slot.dia]) matrix[slot.dia] = {};
    matrix[slot.dia][slot.tempo] = slot;
  });

  let tableRowsHTML = '';
  temposArray.forEach(tempo => {
    let cellsHTML = `<td style="padding:10px; border:1px solid #ddd; font-weight:bold; text-align:center; background-color:#f9f9f9;">${tempo}º Tempo</td>`;
    
    dias.forEach(dia => {
      const aula = matrix[dia]?.[tempo];
      if (aula) {
        cellsHTML += `
          <td style="padding:10px; border:1px solid #ddd; text-align:center; background-color:#e0f2f1; color:#004d40;">
            <strong style="display:block; font-size:11px;">${aula.Subject?.codigo || ''}</strong>
            <span style="font-size:11px; font-weight:bold; display:block; margin:4px 0;">${aula.Subject?.nome || ''}</span>
            <span style="font-size:10px; display:inline-block; padding:2px 6px; background-color:#ffffff; border-radius:4px; font-weight:bold;">
              ${aula.Class?.codigo || aula.Class?.name}
            </span>
          </td>`;
      } else {
        cellsHTML += `<td style="padding:10px; border:1px solid #ddd; text-align:center; color:#999; font-style:italic; font-size:10px; background-color:#fafafa;">Livre</td>`;
      }
    });
    tableRowsHTML += `<tr>${cellsHTML}</tr>`;
  });

  return `
    <div style="font-family: sans-serif; max-width: 800px; margin: auto; color: #333; line-height: 1.6;">
      <div style="background-color: #004d40; color: white; padding: 20px; border-radius: 8px 8px 0 0; text-align: center;">
        <h2 style="margin:0;">Olá, Prof. ${teacherName}!</h2>
        <p style="margin:5px 0 0 0; opacity: 0.9;">Sua grade individual de horários para o semestre ativo foi consolidada.</p>
      </div>
      <div style="padding: 20px; border: 1px solid #ddd; border-top: none; border-radius: 0 0 8px 8px; background-color:#fff;">
        <p>Prezado(a) professor(a), confira abaixo os seus dias de aula, tempos e turmas correspondentes:</p>
        
        <table style="width:100%; border-collapse:collapse; margin:20px 0; font-size:12px;">
          <thead>
            <tr style="background-color:#004d40; color:white;">
              <th style="padding:12px; border:1px solid #ddd;">Tempo</th>
              ${dias.map(d => `<th style="padding:12px; border:1px solid #ddd;">${d}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${tableRowsHTML}
          </tbody>
        </table>
        
        <p style="font-size:11px; color:#666; margin-top:20px; border-t: 1px solid #eee; pt:15px;">
          * Este é um e-mail automático enviado pelo Gerenciador de Horários da Instituição. Em caso de dúvidas ou inconsistências, procure a sua coordenação de curso.
        </p>
      </div>
    </div>
  `;
};

// 1. Enviar E-mail de Grade para um Professor Específico
export const sendEmailToTeacher = async (req, res) => {
  const { semesterId, teacherId } = req.body;

  try {
    const teacher = await Teacher.findByPk(teacherId);
    if (!teacher) {
      return res.status(404).json({ error: "Professor não encontrado." });
    }
    
    if (!teacher.email) {
      return res.status(400).json({ error: `O professor ${teacher.name} não possui e-mail cadastrado.` });
    }

    const slots = await ScheduleSlot.findAll({
      where: { SemesterId: semesterId, TeacherId: teacherId },
      include: [
        { model: Class, include: [Course] },
        { model: Subject }
      ]
    });

    if (slots.length === 0) {
      return res.status(400).json({ error: `O professor ${teacher.name} não possui aulas alocadas nesta grade.` });
    }

    const htmlContent = buildTeacherScheduleHTML(teacher.name, slots);

    await transporter.sendMail({
      from: `"Coordenação Acadêmica" <${process.env.SMTP_USER}>`,
      to: teacher.email,
      subject: `[Horários] Sua Grade de Aulas - Semestre Ativo`,
      html: htmlContent
    });

    return res.status(200).json({ message: `E-mail enviado com sucesso para ${teacher.name}!` });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Falha ao enviar e-mail por erro interno no servidor de SMTP." });
  }
};

// 2. Disparar E-mail para TODOS os professores que possuem aulas alocadas
export const sendEmailToAllTeachers = async (req, res) => {
  const { semesterId } = req.body;

  try {
    const slots = await ScheduleSlot.findAll({
      where: { SemesterId: semesterId },
      include: [
        { model: Teacher },
        { model: Class, include: [Course] },
        { model: Subject }
      ]
    });

    // Filtra e agrupa os slots por professor que tenha e-mail válido
    const slotsByTeacher = {};
    slots.forEach(slot => {
      if (slot.Teacher && slot.TeacherId && slot.Teacher.email) {
        if (!slotsByTeacher[slot.TeacherId]) {
          slotsByTeacher[slot.TeacherId] = {
            teacher: slot.Teacher,
            slots: []
          };
        }
        slotsByTeacher[slot.TeacherId].slots.push(slot);
      }
    });

    const teachersToMail = Object.values(slotsByTeacher);

    if (teachersToMail.length === 0) {
      return res.status(400).json({ error: "Nenhum professor com e-mail cadastrado possui horários alocados para disparo." });
    }

    // Processamento e disparo em massa
    const mailPromises = teachersToMail.map(async ({ teacher, slots }) => {
      const htmlContent = buildTeacherScheduleHTML(teacher.name, slots);
      return transporter.sendMail({
        from: `"Coordenação Acadêmica" <${process.env.SMTP_USER}>`,
        to: teacher.email,
        subject: `[Horários] Sua Grade de Aulas - Semestre Ativo`,
        html: htmlContent
      });
    });

    await Promise.all(mailPromises);

    return res.status(200).json({ message: "E-mails em lote disparados com sucesso!" });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Erro interno no processamento do disparo em lote." });
  }
};