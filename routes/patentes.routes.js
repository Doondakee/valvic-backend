const express = require('express');
const router = express.Router();
const patentesController = require('../controllers/patentes.controller');
const { requireAuth, optionalAuth } = require('../middleware/auth');

// GET: Obtener todas las patentes (solo personal autenticado)
router.get('/patentes', requireAuth, patentesController.obtenerPatentes);

// GET: Obtener todos los clientes (con todos los datos) (solo personal autenticado)
router.get('/clientes', requireAuth, patentesController.obtenerClientes);

// GET: Obtener un cliente por patente.
// Público (vista del cliente): devuelve solo datos públicos.
// Con token del personal: devuelve todos los datos.
router.get('/clientes/:patente', optionalAuth, patentesController.obtenerClientePorPatente);

// POST: Crear una nueva patente (solo personal autenticado)
router.post('/patentes', requireAuth, patentesController.crearPatente);

// PUT: Actualizar todos los datos de un cliente (solo personal autenticado)
router.put('/clientes/:patente', requireAuth, patentesController.actualizarCliente);

// DELETE: Eliminar una patente y su cliente asociado (CASCADE) (solo personal autenticado)
router.delete('/patentes/:patente', requireAuth, patentesController.eliminarPatente);

module.exports = router;
