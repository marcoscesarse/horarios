import { Model, DataTypes } from 'sequelize';

export default (sequelize) => {
  class Class extends Model {}

  Class.init({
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
    defaultValue: '', // Evita erros com registos antigos se houver
  },
    turno: { 
      type: DataTypes.ENUM('matutino', 'vespertino', 'noturno'), 
      allowNull: false 
    },
    periodo_letivo: {
      type: DataTypes.INTEGER,
      allowNull: false,
    }
  }, {
    sequelize,
    modelName: 'Class',
    tableName: 'classes'
  });

  return Class;
};