// src/services/reportes.service.js
import { prisma } from '../db.js';
import { eliminarCache, guardarCacheJson, leerCacheJson } from '../cache.js';

export const CLAVE_REPORTE_MAS_PRESTADOS = 'reportes:mas-prestados:top3';
const TTL_REPORTE_SEGUNDOS = 60;

export async function obtenerMasPrestados() {
  const cacheado = await leerCacheJson(CLAVE_REPORTE_MAS_PRESTADOS);
  if (cacheado) {
    return {
      datos: cacheado,
      origen: 'cache',
    };
  }

  const agrupados = await prisma.prestamo.groupBy({
    by: ['libroId'],
    _count: { libroId: true },
    orderBy: [
      { _count: { libroId: 'desc' } },
      { libroId: 'asc' },
    ],
    take: 3,
  });

  const ids = agrupados.map((g) => g.libroId);
  const libros = ids.length
    ? await prisma.libro.findMany({
        where: { id: { in: ids } },
        select: { id: true, titulo: true, autor: true, isbn: true, portada: true },
      })
    : [];

  const mapaLibros = new Map(libros.map((l) => [l.id, l]));

  const top3 = agrupados.map((item) => ({
    libroId: item.libroId,
    totalPrestamos: item._count.libroId,
    libro: mapaLibros.get(item.libroId) ?? null,
  }));

  await eliminarCache(CLAVE_REPORTE_MAS_PRESTADOS);
  await guardarCacheJson(CLAVE_REPORTE_MAS_PRESTADOS, top3, TTL_REPORTE_SEGUNDOS);

  return {
    datos: top3,
    origen: 'postgres',
  };
}