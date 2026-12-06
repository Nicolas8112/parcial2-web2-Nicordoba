// src/services/auth.service.js
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { prisma } from '../db.js';
import { conflicto, datosInvalidos } from '../errores.js';

const BCRYPT_ROUNDS = 10;
const SELECT_SOCIO_SEGURO = {
  id: true,
  nombre: true,
  email: true,
  rol: true,
  creadoEn: true,
};

function firmarToken(socio) {
  return jwt.sign(
    { sub: socio.id, rol: socio.rol },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRA ?? '2h' }
  );
}

export async function registrar({ nombre, email, password }) {
  const emailNormalizado = email.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  try {
    const socio = await prisma.socio.create({
      data: {
        nombre: nombre.trim(),
        email: emailNormalizado,
        passwordHash,
        rol: 'SOCIO',
      },
      select: SELECT_SOCIO_SEGURO,
    });

    return {
      token: firmarToken(socio),
      socio,
    };
  } catch (error) {
    if (error.code === 'P2002') {
      throw conflicto(`Ya existe un socio registrado con el email ${emailNormalizado}`);
    }
    throw error;
  }
}

export async function login({ email, password }) {
  const emailNormalizado = email.trim().toLowerCase();

  const socio = await prisma.socio.findUnique({
    where: { email: emailNormalizado },
  });

  if (!socio) {
    throw datosInvalidos('Credenciales inválidas');
  }

  const coincide = await bcrypt.compare(password, socio.passwordHash);
  if (!coincide) {
    throw datosInvalidos('Credenciales inválidas');
  }

  const { passwordHash: _omitido, ...socioSeguro } = socio;

  return {
    token: firmarToken(socioSeguro),
    socio: socioSeguro,
  };
}