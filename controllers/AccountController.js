import { Op } from "sequelize";
import jwt from "jsonwebtoken";
import {Account} from "../models/index.js";

// Acessa o modelo inicializado pelo Sequelize através da index de modelos

// Segredos para encriptação dos Tokens (use variáveis de ambiente .env em produção)
const ACCESS_TOKEN_SECRET = process.env.ACCESS_TOKEN_SECRET || "access_super_secret_key_123456";
const REFRESH_TOKEN_SECRET = process.env.REFRESH_TOKEN_SECRET || "refresh_super_secret_key_654321";

export const AccountController = {
    // 1. Registro de Novas Contas (Hhooks automáticos tratam a senha)
    register: async (req, res) => {
        try {
            const { email, password } = req.body;
            if (!email || !password) {
                return res.status(400).json({ error: "E-mail e senha são obrigatórios." });
            }

            // Verifica duplicidade
            const existingAccount = await Account.findOne({ where: { email } });
            if (existingAccount) {
                return res.status(400).json({ error: "Este e-mail já está cadastrado." });
            }

            const account = await Account.create({ email, password });
            
            // Retorna dados públicos (omitindo a senha hash)
            return res.status(201).json({
                id: account.id,
                email: account.email,
                message: "Conta criada com sucesso!"
            });
        } catch (error) {
            console.error(error);
            return res.status(500).json({ error: "Erro ao criar conta." });
        }
    },

    // 2. Login com geração de Access e Refresh Tokens
    login: async (req, res) => {
        try {
            const { email, password } = req.body;
            if (!email || !password) {
                return res.status(400).json({ error: "E-mail e senha são obrigatórios." });
            }

            const account = await Account.findOne({ where: { email } });
            if (!account) {
                return res.status(401).json({ error: "Credenciais inválidas." });
            }

            // Compara a senha usando o método do Model
            const isPasswordValid = await account.comparePassword(password);
            if (!isPasswordValid) {
                return res.status(401).json({ error: "Credenciais inválidas." });
            }

            // Geração dos Tokens
            const accessToken = jwt.sign(
                { id: account.id, email: account.email },
                ACCESS_TOKEN_SECRET,
                { expiresIn: "15m" } // Tempo de vida curto para segurança
            );

            const refreshToken = jwt.sign(
                { id: account.id },
                REFRESH_TOKEN_SECRET,
                { expiresIn: "7d" } // Tempo de vida longo
            );

            // Persiste o Refresh Token no banco de dados para controle de logout/revogação
            await account.update({ refreshToken });

            // Envia o Refresh Token em um Cookie HttpOnly super seguro
            res.cookie("refreshToken", refreshToken, {
                httpOnly: true, // Impede acesso via JavaScript (mitiga XSS)
                secure: process.env.NODE_ENV === "production", // Apenas HTTPS em produção
                sameSite: "strict", // Protege contra CSRF
                maxAge: 7 * 24 * 60 * 60 * 1000 // 7 dias em milissegundos
            });

            return res.status(200).json({
                user: { id: account.id, email: account.email },
                accessToken,
                message: "Login efetuado com sucesso!"
            });
        } catch (error) {
            console.error(error);
            return res.status(500).json({ error: "Erro ao autenticar usuário." });
        }
    },

    // 3. Obtenção de novo Access Token a partir do Refresh Token
    refresh: async (req, res) => {
        try {
            // Busca o token nos Cookies ou, alternativamente, no corpo da requisição
            const token = req.cookies?.refreshToken || req.body.refreshToken;

            if (!token) {
                return res.status(401).json({ error: "Refresh token ausente ou inválido." });
            }

            // Valida a assinatura do token
            let decoded;
            try {
                decoded = jwt.verify(token, REFRESH_TOKEN_SECRET);
            } catch (err) {
                return res.status(403).json({ error: "Sessão expirada. Faça login novamente." });
            }

            // Verifica se o usuário e o token batem com o banco
            const account = await Account.findByPk(decoded.id);
            if (!account || account.refreshToken !== token) {
                return res.status(403).json({ error: "Token de sessão inválido ou revogado." });
            }

            // Emite um novo Access Token atualizado
            const newAccessToken = jwt.sign(
                { id: account.id, email: account.email },
                ACCESS_TOKEN_SECRET,
                { expiresIn: "15m" }
            );

            return res.status(200).json({ accessToken: newAccessToken });
        } catch (error) {
            console.error(error);
            return res.status(500).json({ error: "Erro ao processar refresh de token." });
        }
    },

    // 4. Logout / Revogação de Acesso
    logout: async (req, res) => {
        try {
            const token = req.cookies?.refreshToken || req.body.refreshToken;

            if (token) {
                // Remove o token do banco de dados (invalida imediatamente qualquer refresh futuro)
                const account = await Account.findOne({ where: { refreshToken: token } });
                if (account) {
                    await account.update({ refreshToken: null });
                }
            }

            // Limpa o cookie do navegador
            res.clearCookie("refreshToken", {
                httpOnly: true,
                secure: process.env.NODE_ENV === "production",
                sameSite: "strict"
            });

            return res.status(200).json({ message: "Sessão encerrada com sucesso." });
        } catch (error) {
            console.error(error);
            return res.status(500).json({ error: "Erro ao efetuar logout." });
        }
    },

    // =========================================================================
    // CRUD PADRÃO (Agora Protegido por Token)
    // =========================================================================
    updateAccount: async (req, res) => {
        try {
            const account = await Account.findByPk(req.params.id);
            if (!account) {
                return res.status(404).json({ error: 'Conta não encontrada.' });
            }
            await account.update(req.body);
            res.status(200).json({ id: account.id, email: account.email });
        } catch (error) {
            res.status(500).json({ error: 'Erro ao atualizar conta.' });
        }
    },
    
    deleteAccount: async (req, res) => {
        try {
            const account = await Account.findByPk(req.params.id);
            if (!account) {
                return res.status(404).json({ error: 'Conta não encontrada.' });
            }
            await account.destroy();
            res.status(200).json({ message: 'Conta excluída com sucesso.' });
        } catch (error) {
            res.status(500).json({ error: 'Erro ao excluir conta.' });
        }
    },
    
    getAllAccounts: async (req, res) => {
        try {
            const accounts = await Account.findAll({
                attributes: ['id', 'email', 'createdAt'] // Nunca retorna hashes de senha nas listagens
            });
            res.status(200).json(accounts);
        } catch (error) {
            res.status(500).json({ error: 'Erro ao buscar contas.' });
        }
    },
    
    getAccountById: async (req, res) => {
        try {
            const account = await Account.findByPk(req.params.id, {
                attributes: ['id', 'email', 'createdAt']
            });
            if (!account) {
                return res.status(404).json({ error: 'Conta não encontrada.' });
            }
            res.status(200).json(account);
        } catch (error) {
            res.status(500).json({ error: 'Erro ao buscar conta.' });
        }
    },

    searchAccount: async (req, res) => {
        try {
            const accounts = await Account.findAll({
                where: {
                    email: { [Op.like]: `%${req.query.email || ""}%` }
                },
                attributes: ['id', 'email', 'createdAt']
            });
            res.status(200).json(accounts);
        } catch (error) {
            res.status(500).json({ error: 'Erro ao buscar contas.' });
        }
    }
};