require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');

if (!process.env.JWT_SECRET) {
  console.error('ERROR: falta la variable de entorno JWT_SECRET. Agregala al .env antes de iniciar el servidor.');
  process.exit(1);
}

const categoriasRoutes = require('./routes/categorias.routes');
const productosRoutes = require('./routes/productos.routes');
const usuariosRoutes = require('./routes/usuarios.routes');
const patentesRoutes = require('./routes/patentes.routes');
const { responderOk } = require('./utils/respuesta');

const app = express();
const PORT = process.env.PORT || 5000;

// Render está detrás de un proxy (necesario para que el rate limit vea la IP real)
app.set('trust proxy', 1);

app.use(helmet());

const origenesPermitidos = (process.env.CORS_ORIGINS || 'http://localhost:5173,http://localhost:5174,http://127.0.0.1:5173')
  .split(',')
  .map(origen => origen.trim())
  .filter(Boolean);

if (!process.env.CORS_ORIGINS) {
  console.warn('Aviso: CORS_ORIGINS no está definido; se permiten solo orígenes locales de desarrollo.');
}

app.use(cors({
  origin: (origin, callback) => {
    // Sin Origin: curl, uptime checks, apps nativas
    if (!origin) return callback(null, true);
    if (origenesPermitidos.includes(origin)) return callback(null, true);
    return callback(null, false);
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json({ limit: '10mb' }));

// Rate limit para el login: máximo 15 intentos fallidos cada 15 minutos por IP
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Demasiados intentos de inicio de sesión. Intentá nuevamente más tarde.'
  }
});

app.use('/api/login', loginLimiter);

// ==========================================
// RUTAS
// ==========================================
app.use('/api', categoriasRoutes);
app.use('/api', productosRoutes);
app.use('/api', usuariosRoutes);
app.use('/api', patentesRoutes);

// ==========================================
// DIAGNÓSTICO (público, para uptime/keep-alive)
// ==========================================
app.get('/api/test', (req, res) => {
  responderOk(res, {
    message: 'Backend funcionando',
    timestamp: new Date(),
    version: '1.0.0'
  });
});

// ==========================================
// INICIAR SERVIDOR
// ==========================================
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
});

module.exports = app;
