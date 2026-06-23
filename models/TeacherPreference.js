import { Model, DataTypes } from 'sequelize';

export default (sequelize) => {
  class TeacherPreference extends Model {}

  TeacherPreference.init({
    id: { 
      type: DataTypes.UUID, 
      defaultValue: DataTypes.UUIDV4, 
      primaryKey: true 
    },
    dias: { 
      type: DataTypes.TEXT, 
      allowNull: false,
      defaultValue: '[]',
      get() {
        const rawValue = this.getDataValue('dias');
        return rawValue ? JSON.parse(rawValue) : [];
      },
      set(value) {
        this.setDataValue('dias', JSON.stringify(value));
      }
    },
    aulas_max: { 
      type: DataTypes.INTEGER, 
      defaultValue: 6 
    }
  }, {
    sequelize,
    modelName: 'TeacherPreference',
    tableName: 'teacher_preferences'
  });

  return TeacherPreference;
};