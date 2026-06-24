import { Model, DataTypes } from 'sequelize';
import crypto from 'crypto';

export default (sequelize) => {
  class Teacher extends Model {}

  Teacher.init({
    id: { 
      type: DataTypes.UUID, 
      defaultValue: DataTypes.UUIDV4, 
      primaryKey: true 
    },
    name: { 
      type: DataTypes.STRING, 
      allowNull: false 
    },
    email: { 
      type: DataTypes.STRING, 
      allowNull: false,
      validate: { isEmail: true }
    },
    access_token: { 
      type: DataTypes.STRING, 
      defaultValue: () => crypto.randomBytes(24).toString('hex'),
      unique: true 
    },is_configured: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      field: 'is_configured' // Garante o mapeamento correto no banco
    }
  }, {
    sequelize,
    modelName: 'Teacher',
    tableName: 'teachers'
  });

  return Teacher;
};