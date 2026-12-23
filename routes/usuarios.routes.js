const express = require('express');
const router = express.Router();
const usuariosController = require('../controllers/usuarios.controller');
const { requireAuth, requireAdmin, optionalAuth } = require('../middleware/auth');

// GET: Obtener todos los usuarios (solo administrador)
router.get('/usuarios', requireAuth, requireAdmin, usuariosController.obtenerUsuarios);

// GET: Obtener solo usuarios pendientes (activo = false) (solo administrador)
router.get('/usuarios/pendientes', requireAuth, requireAdmin, usuariosController.obtenerUsuariosPendientes);

// POST: Login de usuario (público, con rate limit en server.js)
router.post('/login', usuariosController.loginUsuario);

// POST: Registro / creación de usuario.
// Público: siempre crea empleado. Con token de administrador permite elegir rol.
router.post('/usuarios', optionalAuth, usuariosController.crearUsuario);

// PUT: Actualizar usuario (solo administrador)
router.put('/usuarios/:id', requireAuth, requireAdmin, usuariosController.actualizarUsuario);

// DELETE: Eliminar usuario (solo administrador)
router.delete('/usuarios/:id', requireAuth, requireAdmin, usuariosController.eliminarUsuario);

module.exports = router;
