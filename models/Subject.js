import { Model, DataTypes } from 'sequelize';

export default (sequelize) => {
  class Subject extends Model {}

  Subject.init({
    id: { 
      type: DataTypes.UUID, 
      defaultValue: DataTypes.UUIDV4, 
      primaryKey: true 
    },
    nome: { 
      type: DataTypes.STRING, 
      allowNull: false 
    },
    codigo: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: '', // Evita erros com registos antigos se houver
    }
  }, {
    sequelize,
    modelName: 'Subject',
    tableName: 'subjects'
  });

  return Subject;
};