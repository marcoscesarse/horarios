import { Sequelize } from 'sequelize';
import configJson from '../config/database.js'; // Ajuste o caminho se necessário

// Carrega as configurações do ambiente atual (development por padrão)
const env = process.env.NODE_ENV || 'development';
const config = configJson[env];

const sequelize = new Sequelize(config.database, config.username, config.password, config);

// Importações explícitas padrão ESM
import initSemester from './Semester.js';
import initClass from './Class.js';
import initSubject from './Subject.js';
import initTeacher from './Teacher.js';
import initTeacherPreference from './TeacherPreference.js';
import initScheduleSlot from './ScheduleSlot.js';
import CourseFactory from './Course.js';
import CourseSubjectFactory from './CourseSubject.js';
import SemesterSubjectFactory from './SemesterSubject.js';
import AccountFactory from './Account.js';



// Inicializa os modelos passando a instância do Sequelize
const Semester = initSemester(sequelize);
const Class = initClass(sequelize);
const Subject = initSubject(sequelize);
const Teacher = initTeacher(sequelize);
const TeacherPreference = initTeacherPreference(sequelize);
const ScheduleSlot = initScheduleSlot(sequelize);
// Inicializa os modelos de Curso e CourseSubject
const Course = CourseFactory(sequelize);
const CourseSubject = CourseSubjectFactory(sequelize);
const SemesterSubject = SemesterSubjectFactory(sequelize);
const Account = AccountFactory(sequelize);

Account.hasMany(Semester, {foreignKey : 'AccountId'});
Semester.belongsTo(Account, {foreignKey : 'AccountId'});
Account.hasMany(Course, {foreignKey : 'AccountId'});
Course.belongsTo(Account, {foreignKey : 'AccountId'});
Account.hasMany(Subject, {foreignKey : 'AccountId'});
Subject.belongsTo(Account, {foreignKey : 'AccountId'});
Account.hasMany(Teacher, {foreignKey : 'AccountId'});
Teacher.belongsTo(Account, {foreignKey : 'AccountId'});

Semester.hasMany(SemesterSubject, {foreignKey : 'SemesterId'});
SemesterSubject.belongsTo(Semester, {foreignKey : 'SemesterId'});
Subject.belongsToMany(Semester,{through : SemesterSubject});

// =========================================================================
// DEFINIÇÃO DAS ASSOCIAÇÕES (RELACIONAMENTOS)
// =========================================================================

// Semestre possui muitos elementos
Semester.hasMany(Class); Class.belongsTo(Semester);
Semester.hasMany(Subject); Subject.belongsTo(Semester);
Semester.hasMany(Teacher); Teacher.belongsTo(Semester);
Semester.hasMany(ScheduleSlot); ScheduleSlot.belongsTo(Semester);

CourseSubject.hasMany(SemesterSubject, { foreignKey: 'CourseSubjectId' });
SemesterSubject.belongsTo(CourseSubject, { foreignKey: 'CourseSubjectId' });

// Relacionamento Muitos-para-Muitos (M:N) -> Turmas e Disciplinas
Subject.belongsToMany(Class, { through: 'subject_classes' });
Class.belongsToMany(Subject, { through: 'subject_classes' });

// Relacionamentos do Professor
Teacher.hasOne(TeacherPreference); TeacherPreference.belongsTo(Teacher);

// Preferências de matérias (M:N)
Teacher.belongsToMany(Subject, { through: 'teacher_subject_preferences', as: 'PreferredSubjects' });
Subject.belongsToMany(Teacher, { through: 'teacher_subject_preferences' });
CourseSubject.belongsTo(Subject, { foreignKey: 'SubjectId' });
CourseSubject.belongsTo(Course, { foreignKey: 'CourseId' });

// O Horário (ScheduleSlot) une tudo
Class.hasMany(ScheduleSlot); ScheduleSlot.belongsTo(Class);
Subject.hasMany(ScheduleSlot); ScheduleSlot.belongsTo(Subject);
Teacher.hasMany(ScheduleSlot); ScheduleSlot.belongsTo(Teacher);

// =========================================================================
// ASSOCIAÇÕES DA NOVA REGRA DE NEGÓCIO
// =========================================================================

// A) Relacionamento Muitos-para-Muitos entre Curso e Disciplina via CourseSubject
Course.belongsToMany(Subject, { through: CourseSubject });
Subject.belongsToMany(Course, { through: CourseSubject });

// B) Uma Turma (Class) agora pertence a um Curso específico
Course.hasMany(Class, { foreignKey: 'CourseId' });
Class.belongsTo(Course, { foreignKey: 'CourseId' });

// Exportação no padrão ESM
export {
  sequelize,
  Sequelize,
  Semester,
  Class,
  Subject,
  Teacher,
  TeacherPreference,
  ScheduleSlot,
  Course,
  CourseSubject,
  SemesterSubject,
  Account
};