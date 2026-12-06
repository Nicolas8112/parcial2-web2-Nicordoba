// src/controllers/auth.controller.js
import * as servicio from '../services/auth.service.js';

export async function registrar(req, res, next) {
  try {
    const { nombre, email, password } = req.body;
    const resultado = await servicio.registrar({ nombre, email, password });
    res.status(201).json(resultado);
  } catch (error) {
    next(error);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const resultado = await servicio.login({ email, password });
    res.json(resultado);
  } catch (error) {
    next(error);
  }
}