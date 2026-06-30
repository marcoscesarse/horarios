import jwt from "jsonwebtoken";

const ACCESS_TOKEN_SECRET = process.env.ACCESS_TOKEN_SECRET || "access_super_secret_key_123456";

/**
 * Middleware que intercepta e valida requisições contendo Token JWT
 */
export const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    
    // Suporta cabeçalhos no formato "Bearer <token>" ou apenas o token direto
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        console.log("Token de autenticação ausente.");
        return res.status(401).json({ error: "Acesso negado. Token de autenticação não fornecido." });
    }

    try {
        // Valida a integridade e expiração do JWT
        const decoded = jwt.verify(token, ACCESS_TOKEN_SECRET);
        
        // Insere os dados decodificados do usuário na requisição para uso nos controllers subsequentes
        req.user = decoded;
        
        next(); // Permite que a requisição prossiga para a rota
    } catch (error) {
        return res.status(403).json({ error: "Token inválido ou expirado." });
    }
};