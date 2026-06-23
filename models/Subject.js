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
    },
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
    }
  }, {
    sequelize,
    modelName: 'Subject',
    tableName: 'subjects'
  });

  return Subject;
};