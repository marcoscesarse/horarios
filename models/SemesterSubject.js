import { DataTypes } from 'sequelize';

export default (sequelize) => {
  const SemesterSubject = sequelize.define('SemesterSubject', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true
    },
    // Guarda se a disciplina está ativa/ofertada neste semestre específico
    ofertada: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false
    },
    SemesterId :{
      type : DataTypes.INTEGER,
      allowNull : false
    },
     CourseSubjectId:{
      type: DataTypes.UUID,
      allowNull : true
    } 
  }, {
    tableName: 'semester_subjects'
  });

  return SemesterSubject;
};