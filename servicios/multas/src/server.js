// servicios/multas/src/server.js — microservicio de multas (puerto 4002)
import 'dotenv/config';
import express from 'express';
import { createClient } from 'redis';

const app = express();
app.use(express.json());

const TARIFA_DIA = 1000;
const TTL_SEGUNDOS = 60;

let redisClient = null;
let redisListo = false;
let siguienteId = 1;
const multasRegistradas = [];

if (process.env.REDIS_URL) {
  redisClient = createClient({ url: process.env.REDIS_URL });

  redisClient.on('ready', () => {
    redisListo = true;
    console.log('[redis] conectado en multas');
  });

  redisClient.on('error', (err) => {
    redisListo = false;
    console.warn('[redis] no disponible, se continúa sin caché:', err.message);
  });

  redisClient.connect().catch(() => {
    redisListo = false;
  });
}

async function leerCache(clave) {
  if (!redisClient || !redisListo) return null;
  try {
    return await redisClient.get(clave);
  } catch {
    return null;
  }
}

async function guardarCache(clave, valor, ttl = TTL_SEGUNDOS) {
  if (!redisClient || !redisListo) return;
  try {
    await redisClient.set(clave, valor, { EX: ttl });
  } catch {
    // ignorar fallo de caché
  }
}

app.get('/salud', (req, res) => {
  res.json({ servicio: 'multas', ok: true, redis: redisListo });
});

app.use((req, res, next) => {
  const token = req.headers['x-token-interno'];
  if (!process.env.TOKEN_INTERNO || token !== process.env.TOKEN_INTERNO) {
    return res.status(401).json({ error: 'Servicio no autorizado' });
  }
  next();
});

app.post('/multas', async (req, res) => {
  const { prestamoId, socioId, diasRetraso } = req.body ?? {};

  const esValido =
    Number.isInteger(prestamoId) && prestamoId > 0 &&
    Number.isInteger(socioId) && socioId > 0 &&
    Number.isInteger(diasRetraso) && diasRetraso > 0;

  if (!esValido) {
    return res.status(400).json({
      error: 'prestamoId, socioId y diasRetraso deben ser enteros positivos',
    });
  }

  const claveCache = `multa:prestamo:${prestamoId}`;
  const cacheado = await leerCache(claveCache);
  if (cacheado) {
    return res.status(201).json(JSON.parse(cacheado));
  }

  const multa = {
    id: siguienteId++,
    prestamoId,
    socioId,
    diasRetraso,
    monto: diasRetraso * TARIFA_DIA,
  };

  multasRegistradas.push(multa);
  await guardarCache(claveCache, JSON.stringify(multa), TTL_SEGUNDOS);

  return res.status(201).json(multa);
});

app.get('/multas', async (req, res) => {
  const socioIdNum = Number(req.query.socioId);
  if (!Number.isInteger(socioIdNum) || socioIdNum <= 0) {
    return res.status(400).json({ error: 'socioId debe ser un entero positivo' });
  }

  const claveCache = `multas:socio:${socioIdNum}`;
  const cacheado = await leerCache(claveCache);
  if (cacheado) {
    return res.json(JSON.parse(cacheado));
  }

  const filtradas = multasRegistradas.filter((m) => m.socioId === socioIdNum);
  await guardarCache(claveCache, JSON.stringify(filtradas), TTL_SEGUNDOS);

  return res.json(filtradas);
});

const PUERTO = process.env.PORT ?? 4002;
app.listen(PUERTO, (error) => {
  if (error) throw error;
  console.log(`Multas en http://localhost:${PUERTO}`);
});