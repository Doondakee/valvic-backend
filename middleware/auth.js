const jwt = require('jsonwebtoken');
const { responderError } = require('../utils/respuesta');

const obtenerToken = (req) => {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
};

const crearUsuarioDesdePayload = (payload) => ({
  id: payload.sub,
  nombre: payload.nombre,
  rol: payload.rol
});

// Requiere token válido. Deja el usuario en req.usuario
const requireAuth = (req, res, next) => {
  const token = obtenerToken(req);

  if (!token) {
    return responderError(res, 401, 'No autorizado. Iniciá sesión.');
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.usuario = crearUsuarioDesdePayload(payload);
    return next();
  } catch {
    return responderError(res, 401, 'Sesión inválida o expirada. Volvé a iniciar sesión.');
  }
};

// Si viene un token válido lo adjunta en req.usuario; si no, sigue sin usuario
const optionalAuth = (req, res, next) => {
  const token = obtenerToken(req);

  if (token) {
    try {
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      req.usuario = crearUsuarioDesdePayload(payload);
    } catch {
      req.usuario = null;
    }
  } else {
    req.usuario = null;
  }

  return next();
};

// Requiere usuario autenticado con rol administrador
const requireAdmin = (req, res, next) => {
  if (!req.usuario) {
    return responderError(res, 401, 'No autorizado. Iniciá sesión.');
  }

  if (req.usuario.rol !== 'administrador') {
    return responderError(res, 403, 'No tenés permisos para realizar esta acción');
  }

  return next();
};

module.exports = { requireAuth, optionalAuth, requireAdmin };
