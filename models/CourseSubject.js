import { DataTypes } from 'sequelize';

export default (sequelize) => {
  const CourseSubject = sequelize.define('CourseSubject', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true
    },
    // Regras que agora variam por curso:
    carga_tempos: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    dia_obrigatorio: {
      type: DataTypes.ENUM('Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'),
      allowNull: true
    },
    pode_dividir: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    // Período/Semestre ideal do curso (Ex: 1º período, 2º período)
    periodo_letivo: {
      type: DataTypes.INTEGER,
      allowNull: false
    },tempo_inicio: {
      type: DataTypes.INTEGER,
      allowNull: true,
      comment: "Se preenchido, crava a disciplina a partir deste horário"
    },
    is_exclusiva: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      comment: "Se true, proíbe que qualquer outra disciplina divida o dia com ela"
    }
  }, {
    tableName: 'course_subjects'
  });

  return CourseSubject;
};