import { Router } from 'express';
import multer from 'multer';
import { importSubjectsCSV, importTeachersCSV } from '../controllers/importController.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';

const router = Router();
router.use(authenticateToken);

// Configura o multer para salvar temporariamente na pasta 'uploads/'
const upload = multer({ dest: 'uploads/' });

// Endpoints de Importação
router.post('/subjects', upload.single('file'), importSubjectsCSV);
router.post('/teachers', upload.single('file'), importTeachersCSV);

export default router;