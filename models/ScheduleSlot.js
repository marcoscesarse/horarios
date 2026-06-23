import { Model, DataTypes } from 'sequelize';

export default (sequelize) => {
  class ScheduleSlot extends Model {}

  ScheduleSlot.init({
    id: { 
      type: DataTypes.UUID, 
      defaultValue: DataTypes.UUIDV4, 
      primaryKey: true 
    },
    dia: { 
      type: DataTypes.ENUM('Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'), 
      allowNull: false 
    },
    tempo: { 
      type: DataTypes.INTEGER, 
      allowNull: false 
    },
    manual_override: { 
      type: DataTypes.BOOLEAN, 
      defaultValue: false 
    }
  }, {
    sequelize,
    modelName: 'ScheduleSlot',
    tableName: 'schedule_slots'
  });

  return ScheduleSlot;
};