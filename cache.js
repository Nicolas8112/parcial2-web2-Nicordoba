// src/cache.js — cliente Redis resiliente para caché del core
import { createClient } from 'redis';

let client = null;
let listo = false;

if (process.env.REDIS_URL) {
  client = createClient({ url: process.env.REDIS_URL });

  client.on('ready', () => {
    listo = true;
  });

  client.on('error', (err) => {
    listo = false;
    console.warn('[redis] no disponible en core:', err.message);
  });

  client.connect().catch(() => {
    listo = false;
  });
}

export async function leerCacheJson(clave) {
  if (!client || !listo) return null;
  try {
    const raw = await client.get(clave);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function guardarCacheJson(clave, valor, ttlSegundos = 60) {
  if (!client || !listo) return;
  try {
    await client.set(clave, JSON.stringify(valor), { EX: ttlSegundos });
  } catch {
    // ignorar fallo de caché
  }
}

export async function eliminarCache(clave) {
  if (!client || !listo) return;
  try {
    await client.del(clave);
  } catch {
    // ignorar fallo de caché
  }
}