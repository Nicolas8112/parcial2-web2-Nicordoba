// src/middlewares/upload.js
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { datosInvalidos } from '../errores.js';

const carpetaDestino = process.env.UPLOAD_DIR ?? 'uploads/portadas';
fs.mkdirSync(carpetaDestino, { recursive: true });

const TIPOS_PERMITIDOS = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, carpetaDestino);
  },
  filename: (req, file, cb) => {
    const ext = TIPOS_PERMITIDOS[file.mimetype] ?? path.extname(file.originalname).toLowerCase();
    const sufijo = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
    cb(null, `libro-${req.params.id}-${sufijo}${ext}`);
  },
});

function fileFilter(req, file, cb) {
  if (!TIPOS_PERMITIDOS[file.mimetype]) {
    return cb(datosInvalidos('Solo se permiten imágenes JPEG, PNG o WEBP'));
  }
  cb(null, true);
}

export const subirPortada = multer({
  storage,
  fileFilter,
  limits: { fileSize: 2 * 1024 * 1024 }, // 2 MB
}).single('portada');