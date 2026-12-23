const express = require('express');
const router = express.Router();
const productosController = require('../controllers/productos.controller');
const { requireAuth, requireAdmin } = require('../middleware/auth');

// GET: Obtener todos los productos (opcional ?categoria=)
router.get('/productos', requireAuth, productosController.obtenerProductos);

// GET: Verificar si un código ya existe (?codigo=). Va antes de /:id
router.get('/productos/verificar-codigo', requireAuth, productosController.verificarCodigo);

// GET: Obtener un producto por ID
router.get('/productos/:id', requireAuth, productosController.obtenerProductoPorId);

// PUT: Actualizar múltiples productos en lote (BATCH) (solo administrador)
router.put('/productos/batch', requireAuth, requireAdmin, productosController.actualizarProductosBatch);

// POST: Crear nuevo producto (solo administrador)
router.post('/productos', requireAuth, requireAdmin, productosController.crearProducto);

// PUT: Actualizar producto individual (solo administrador)
router.put('/productos/:id', requireAuth, requireAdmin, productosController.actualizarProducto);

// PATCH: Actualizar stock (vender) - cualquier usuario autenticado
router.patch('/productos/:id/stock', requireAuth, productosController.actualizarStock);

// DELETE: Eliminar producto (solo administrador)
router.delete('/productos/:id', requireAuth, requireAdmin, productosController.eliminarProducto);

module.exports = router;
