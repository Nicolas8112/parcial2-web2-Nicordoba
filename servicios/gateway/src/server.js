// servicios/gateway/src/server.js — API Gateway (puerto 4000)
import 'dotenv/config';
import express from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';

const app = express();

const PUERTO = process.env.PORT ?? 4000;
const CORE_URL = process.env.CORE_URL ?? 'http://localhost:4001';
const MULTAS_URL = process.env.MULTAS_URL ?? 'http://localhost:4002';
const TIMEOUT_SALUD_MS = 2000;

async function consultarSalud(url) {
  try {
    const res = await fetch(`${url}/salud`, {
      signal: AbortSignal.timeout(TIMEOUT_SALUD_MS),
    });
    if (!res.ok) return 'caido';
    const data = await res.json().catch(() => null);
    return data && data.ok !== false ? 'ok' : 'caido';
  } catch {
    return 'caido';
  }
}

// Salud agregada del gateway, core y multas
app.get('/salud', async (req, res) => {
  const [core, multas] = await Promise.all([
    consultarSalud(CORE_URL),
    consultarSalud(MULTAS_URL),
  ]);

  const todoOk = core === 'ok' && multas === 'ok';
  res.status(todoOk ? 200 : 503).json({
    gateway: 'ok',
    servicios: { core, multas },
  });
});

// Bloquear acceso externo directo a /multas
app.all('/multas', (req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

// Proxy hacia el core para /api, /portadas y /socket.io
const proxyCore = createProxyMiddleware({
  target: CORE_URL,
  changeOrigin: true,
  ws: true,
});

app.use((req, res, next) => {
  const esRutaCore =
    req.url === '/api' ||
    req.url.startsWith('/api/') ||
    req.url === '/portadas' ||
    req.url.startsWith('/portadas/') ||
    req.url.startsWith('/socket.io');

  if (!esRutaCore) return next();
  return proxyCore(req, res, next);
});

app.use(['/api', '/portadas', '/socket.io'], proxyCore);

// 404 en JSON para cualquier otra ruta
app.use((req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

const servidor = app.listen(PUERTO, (error) => {
  if (error) throw error;
  console.log(`Gateway en http://localhost:${PUERTO}`);
});

// Soporte explícito para upgrade de WebSocket (Socket.IO)
servidor.on('upgrade', (req, socket, head) => {
  if (req.url?.startsWith('/socket.io') && typeof proxyCore.upgrade === 'function') {
    proxyCore.upgrade(req, socket, head);
  }
});