// src/app.js — configura Express (sin arrancarlo)
import express from 'express';
import morgan from 'morgan';
import authRouter from './routes/auth.routes.js';
import librosRouter from './routes/libros.routes.js';
import prestamosRouter from './routes/prestamos.routes.js';
import sociosRouter from './routes/socios.routes.js';
import { manejadorErrores } from './middlewares/errores.js';
import path from 'node:path';
import { prisma } from './db.js';
import reportesRouter from './routes/reportes.routes.js';

const app = express();

app.use(morgan('dev'));
app.use(express.json());
app.use('/uploads', express.static(path.resolve('uploads')));

app.get('/', (req, res) => res.json({ nombre: 'Biblioteca API', version: '2.0' }));
app.use('/api/auth', authRouter);
app.use('/api/libros', librosRouter);
app.use('/api/prestamos', prestamosRouter);
app.use('/api/socios', sociosRouter);
app.use('/api/reportes', reportesRouter);

app.get('/salud', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ servicio: 'core', ok: true, db: true });
  } catch (error) {
    res.status(503).json({ servicio: 'core', ok: false, db: false });
  }
});

// 404 para todo lo demás, en JSON (va después de las rutas)
app.use((req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));
app.use(manejadorErrores); // siempre al final

export default app;
