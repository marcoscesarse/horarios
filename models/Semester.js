import { Model, DataTypes } from 'sequelize';

export default (sequelize) => {
  class Semester extends Model {}

  Semester.init({
    id: { 
      type: DataTypes.UUID, 
      defaultValue: DataTypes.UUIDV4, 
      primaryKey: true 
    },
    name: { 
      type: DataTypes.STRING, 
      allowNull: false 
    },
    tempos_manha: { 
      type: DataTypes.INTEGER, 
      defaultValue: 5 
    },
    tempos_tarde: { 
      type: DataTypes.INTEGER, 
      defaultValue: 5 
    },
    tempos_noite: { 
      type: DataTypes.INTEGER, 
      defaultValue: 4 
    }
  }, {
    sequelize,
    modelName: 'Semester',
    tableName: 'semesters'
  });

  return Semester;
};