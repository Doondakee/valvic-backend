const express = require('express');
const router = express.Router();
const categoriasController = require('../controllers/categorias.controller');
const { requireAuth, requireAdmin } = require('../middleware/auth');

// GET: Obtener todas las categorías (solo nombres)
router.get('/categorias', requireAuth, categoriasController.obtenerCategorias);

// GET: Obtener categorías con ID (para edición)
router.get('/categorias/completo', requireAuth, categoriasController.obtenerCategoriasCompleto);

// POST: Crear nueva categoría (solo administrador)
router.post('/categorias', requireAuth, requireAdmin, categoriasController.crearCategoria);

// PUT: Editar categoría (solo administrador)
router.put('/categorias/:id', requireAuth, requireAdmin, categoriasController.editarCategoria);

// DELETE: Eliminar categoría (solo administrador)
router.delete('/categorias/:id', requireAuth, requireAdmin, categoriasController.eliminarCategoria);

module.exports = router;
