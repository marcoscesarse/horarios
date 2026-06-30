import { Model, DataTypes } from 'sequelize';
import bcrypt from 'bcrypt';

export default (sequelize) => {
    class Account extends Model {
        // Método auxiliar para comparar senhas com segurança
        async comparePassword(candidatePassword) {
            return bcrypt.compare(candidatePassword, this.password);
        }
    }

    Account.init({
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true
        },
        email: {
            type: DataTypes.STRING,
            allowNull: false,
            unique: true,
            validate: {
                isEmail: {
                    msg: "O e-mail inserido é inválido."
                }
            }
        },
        password: {
            type: DataTypes.STRING,
            allowNull: false
        },
        // Coluna para armazenar o refresh token ativo para invalidação de sessão remota
        refreshToken: {
            type: DataTypes.TEXT,
            allowNull: true
        }
    }, {
        sequelize,
        tableName: 'accounts',
        hooks: {
            // Criptografa a senha antes de salvar no banco
            beforeCreate: async (account) => {
                if (account.password) {
                    const salt = await bcrypt.genSalt(10);
                    account.password = await bcrypt.hash(account.password, salt);
                }
            },
            // Criptografa a senha se ela for alterada em um update
            beforeUpdate: async (account) => {
                if (account.changed('password')) {
                    const salt = await bcrypt.genSalt(10);
                    account.password = await bcrypt.hash(account.password, salt);
                }
            }
        }
    });

    return Account;
};