// prisma/seed.js — deja la base EXACTAMENTE como la pide el enunciado (ids incluidos).
// Empieza vaciando las tablas y reiniciando los contadores de id: se puede correr las veces que quieras.
import bcrypt from 'bcrypt';
import { prisma } from '../src/db.js';

const DIA = 24 * 60 * 60 * 1000;
const BCRYPT_ROUNDS = 10;

async function main() {
  await prisma.$executeRaw`TRUNCATE "Prestamo", "Libro", "Socio" RESTART IDENTITY CASCADE`;

  const hashSocio = await bcrypt.hash('Socio123!', BCRYPT_ROUNDS);
  const hashBiblio = await bcrypt.hash('Biblio123!', BCRYPT_ROUNDS);

  await prisma.socio.createMany({
    data: [
      { nombre: 'Laura Gómez', email: 'laura@ucaldas.edu.co', passwordHash: hashSocio, rol: 'SOCIO' },
      { nombre: 'Andrés Ríos', email: 'andres@ucaldas.edu.co', passwordHash: hashSocio, rol: 'SOCIO' },
      { nombre: 'Sofía Marín', email: 'sofia@ucaldas.edu.co', passwordHash: hashSocio, rol: 'SOCIO' },
      { nombre: 'Marta Ruiz', email: 'marta@ucaldas.edu.co', passwordHash: hashBiblio, rol: 'BIBLIOTECARIO' },
    ],
  });

  await prisma.libro.createMany({
    data: [
      { titulo: 'Cien años de soledad', autor: 'Gabriel García Márquez', isbn: 'ISBN-001', ejemplaresTotales: 3, ejemplaresDisponibles: 3, portada: null },
      { titulo: 'El amor en los tiempos del cólera', autor: 'Gabriel García Márquez', isbn: 'ISBN-002', ejemplaresTotales: 2, ejemplaresDisponibles: 1, portada: null },
      { titulo: 'Clean Code', autor: 'Robert C. Martin', isbn: 'ISBN-003', ejemplaresTotales: 1, ejemplaresDisponibles: 0, portada: null },
      { titulo: 'Node.js Design Patterns', autor: 'Mario Casciaro', isbn: 'ISBN-004', ejemplaresTotales: 2, ejemplaresDisponibles: 1, portada: null },
      { titulo: 'La vorágine', autor: 'José Eustasio Rivera', isbn: 'ISBN-005', ejemplaresTotales: 1, ejemplaresDisponibles: 1, portada: null },
    ],
  });

  const ahora = Date.now();
  const prestamosSofia = [
    { libroId: 2, offsetLimiteDias: -3 },
    { libroId: 3, offsetLimiteDias: -1 },
    { libroId: 4, offsetLimiteDias: 14 },
  ];

  for (const item of prestamosSofia) {
    const fechaLimite = new Date(ahora + item.offsetLimiteDias * DIA);
    const fechaPrestamo = new Date(fechaLimite.getTime() - 14 * DIA);
    await prisma.prestamo.create({
      data: {
        socioId: 3,
        libroId: item.libroId,
        estado: 'ACTIVO',
        fechaPrestamo,
        fechaLimite,
      },
    });
  }

  console.log('🌱 Base sembrada: 4 socios, 5 libros y 3 préstamos activos');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());