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
    turno: { 
      type: DataTypes.ENUM('matutino', 'vespertino', 'noturno'), 
      allowNull: false 
    }
  }, {
    sequelize,
    modelName: 'Class',
    tableName: 'classes'
  });

  return Class;
};