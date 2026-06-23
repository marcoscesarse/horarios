import { Model, DataTypes } from 'sequelize';

export default (sequelize) => {
  class Course extends Model {}

  Course.init({
    id: { 
      type: DataTypes.UUID, 
      defaultValue: DataTypes.UUIDV4, 
      primaryKey: true 
    },
    name: { 
      type: DataTypes.STRING, 
      allowNull: false 
    },
    codigo: { 
      type: DataTypes.STRING, 
      allowNull: false,
      unique: true // Garante que não existam dois cursos com a mesma sigla (ex: ADS)
    }
  }, {
    sequelize,
    modelName: 'Course',
    tableName: 'courses',
    timestamps: true
  });

  return Course;
};