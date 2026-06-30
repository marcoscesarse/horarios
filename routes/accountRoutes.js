import { Router } from "express";
import { AccountController } from "../controllers/AccountController.js";
import { authenticateToken } from "../middlewares/authMiddleware.js";

const router = Router();

// =========================================================================
// ROTAS PÚBLICAS (Sem proteção por Token)
// =========================================================================
router.post("/register", AccountController.register);
router.post("/login", AccountController.login);
router.post("/refresh", AccountController.refresh);
router.post("/logout", AccountController.logout);

// =========================================================================
// ROTAS PROTEGIDAS (Apenas com Token JWT de Acesso válido)
// =========================================================================
router.get("/", authenticateToken, AccountController.getAllAccounts);
router.get("/search", authenticateToken, AccountController.searchAccount);
router.get("/:id", authenticateToken, AccountController.getAccountById);
router.put("/:id", authenticateToken, AccountController.updateAccount);
router.delete("/:id", authenticateToken, AccountController.deleteAccount);

export default router;