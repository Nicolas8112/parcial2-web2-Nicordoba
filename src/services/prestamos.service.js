// src/services/prestamos.service.js
import { prisma } from '../db.js';
import { conflicto, noEncontrado, prohibido } from '../errores.js';

const DIA = 24 * 60 * 60 * 1000;
const MAX_ACTIVOS = 3;
const TIMEOUT_MULTAS_MS = 3000;

function calcularDiasRetraso(fechaLimite, fechaDevolucion) {
  const limite = new Date(fechaLimite).getTime();
  const devolucion = new Date(fechaDevolucion).getTime();
  if (devolucion <= limite) return 0;
  return Math.floor((devolucion - limite) / DIA);
}

async function registrarMulta({ prestamoId, socioId, diasRetraso }) {
  const baseUrl = process.env.MULTAS_URL;
  const tokenInterno = process.env.TOKEN_INTERNO;

  try {
    if (!baseUrl || !tokenInterno) {
      return { pendiente: true, diasRetraso };
    }

    const respuesta = await fetch(`${baseUrl}/multas`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-token-interno': tokenInterno,
      },
      body: JSON.stringify({ prestamoId, socioId, diasRetraso }),
      signal: AbortSignal.timeout(TIMEOUT_MULTAS_MS),
    });

    if (!respuesta.ok) {
      console.warn(`[multas] respuesta no exitosa (${respuesta.status})`);
      return { pendiente: true, diasRetraso };
    }

    return await respuesta.json();
  } catch (error) {
    console.warn('[multas] no disponible al devolver préstamo:', error.message);
    return { pendiente: true, diasRetraso };
  }
}

export async function prestar(socioId, libroId) {
  return prisma.$transaction(async (tx) => {
    const socio = await tx.socio.findUnique({ where: { id: socioId } });
    if (!socio) throw noEncontrado('Socio no encontrado');

    const libro = await tx.libro.findUnique({ where: { id: libroId } });
    if (!libro) throw noEncontrado('Libro no encontrado');

    const activos = await tx.prestamo.count({ where: { socioId, estado: 'ACTIVO' } });
    if (activos >= MAX_ACTIVOS) throw conflicto(`El socio ya tiene ${MAX_ACTIVOS} préstamos activos`);

    const { count } = await tx.libro.updateMany({
      where: { id: libroId, ejemplaresDisponibles: { gt: 0 } },
      data: { ejemplaresDisponibles: { decrement: 1 } },
    });
    if (count === 0) throw conflicto(`No quedan ejemplares disponibles de "${libro.titulo}"`);

    return tx.prestamo.create({
      data: { socioId, libroId, fechaLimite: new Date(Date.now() + 14 * DIA) },
      include: { libro: { select: { id: true, titulo: true } } },
    });
  });
}

export async function devolver(id) {
  const prestamoActualizado = await prisma.$transaction(async (tx) => {
    const prestamo = await tx.prestamo.findUnique({ where: { id } });
    if (!prestamo) throw noEncontrado('Préstamo no encontrado');

    const fechaDevolucion = new Date();
    const { count } = await tx.prestamo.updateMany({
      where: { id, estado: 'ACTIVO' },
      data: { estado: 'DEVUELTO', fechaDevolucion },
    });
    if (count === 0) throw conflicto('El préstamo ya fue devuelto');

    await tx.libro.update({
      where: { id: prestamo.libroId },
      data: { ejemplaresDisponibles: { increment: 1 } },
    });

    return tx.prestamo.findUnique({ where: { id } });
  });

  const diasRetraso = calcularDiasRetraso(
    prestamoActualizado.fechaLimite,
    prestamoActualizado.fechaDevolucion
  );

  const multa =
    diasRetraso > 0
      ? await registrarMulta({
          prestamoId: prestamoActualizado.id,
          socioId: prestamoActualizado.socioId,
          diasRetraso,
        })
      : null;

  return {
    ...prestamoActualizado,
    multa,
  };
}

export async function historialSocio(socioId, estado, usuario) {
  if (usuario.rol !== 'BIBLIOTECARIO' && usuario.id !== socioId) {
    throw prohibido('Solo puedes consultar tu propio historial de préstamos');
  }

  const socio = await prisma.socio.findUnique({ where: { id: socioId } });
  if (!socio) throw noEncontrado('Socio no encontrado');

  return prisma.prestamo.findMany({
    where: { socioId, estado: estado || undefined },
    orderBy: [{ fechaPrestamo: 'desc' }, { id: 'desc' }],
    include: { libro: { select: { id: true, titulo: true, autor: true } } },
  });
}
