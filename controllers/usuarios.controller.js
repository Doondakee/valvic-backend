const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { supabaseInventario } = require('../config/supabase');
const { responderOk, responderError, responderErrorInterno } = require('../utils/respuesta');

const SALT_ROUNDS = 10;
const MIN_USUARIO = 3;
const MIN_CONTRASENA = 4;
const ROLES_VALIDOS = ['empleado', 'administrador'];
const HORAS_SESION = 12;

const esHashBcrypt = (valor) => typeof valor === 'string' && /^\$2[aby]?\$/.test(valor);

const emailValido = (email) => typeof email === 'string' && email.includes('@');

// ==========================================
// GET: Obtener todos los usuarios (admin)
// ==========================================
const obtenerUsuarios = async (req, res) => {
  try {
    const { data, error } = await supabaseInventario
      .from('usuarios')
      .select('id, nombre_usuario, rol, activo, nombre, apellido, email, fecha_creacion')
      .order('id');

    if (error) throw error;
    responderOk(res, data);
  } catch (error) {
    responderErrorInterno(res, 'Error al obtener usuarios:', error);
  }
};

// ==========================================
// GET: Obtener solo usuarios pendientes (activo = false) (admin)
// ==========================================
const obtenerUsuariosPendientes = async (req, res) => {
  try {
    const { data, error } = await supabaseInventario
      .from('usuarios')
      .select('id, nombre_usuario, rol, activo, fecha_creacion')
      .eq('activo', false)
      .order('fecha_creacion', { ascending: false });

    if (error) throw error;
    responderOk(res, data);
  } catch (error) {
    responderErrorInterno(res, 'Error al obtener usuarios pendientes:', error);
  }
};

// ==========================================
// POST: Login de usuario
// ==========================================
const loginUsuario = async (req, res) => {
  try {
    const { usuario, contrasena } = req.body || {};

    if (typeof usuario !== 'string' || typeof contrasena !== 'string' || !usuario.trim() || !contrasena) {
      return responderError(res, 400, 'Usuario y contraseña son obligatorios');
    }

    const nombreUsuario = usuario.trim();

    const { data, error } = await supabaseInventario
      .from('usuarios')
      .select('id, nombre_usuario, rol, activo, contrasena')
      .eq('nombre_usuario', nombreUsuario)
      .maybeSingle();

    if (error) throw error;

    const credencialesInvalidas = () => responderError(res, 401, 'Usuario o contraseña incorrectos');

    if (!data) return credencialesInvalidas();

    let passwordOk = false;

    if (esHashBcrypt(data.contrasena)) {
      passwordOk = await bcrypt.compare(contrasena, data.contrasena);
    } else if (typeof data.contrasena === 'string') {
      // Compatibilidad con contraseñas viejas en texto plano:
      // si coincide, se migra automáticamente a hash bcrypt
      passwordOk = data.contrasena === contrasena;

      if (passwordOk) {
        try {
          const hash = await bcrypt.hash(contrasena, SALT_ROUNDS);
          const { error: migrarError } = await supabaseInventario
            .from('usuarios')
            .update({ contrasena: hash })
            .eq('id', data.id);

          if (migrarError) console.error('No se pudo migrar la contraseña a hash:', migrarError);
        } catch (migrarErr) {
          console.error('No se pudo migrar la contraseña a hash:', migrarErr);
        }
      }
    }

    if (!passwordOk) return credencialesInvalidas();

    if (!data.activo) {
      return responderError(
        res,
        401,
        'Tu cuenta está pendiente de aprobación. Espera a que un administrador la active.'
      );
    }

    const token = jwt.sign(
      { sub: data.id, nombre: data.nombre_usuario, rol: data.rol },
      process.env.JWT_SECRET,
      { expiresIn: `${HORAS_SESION}h` }
    );

    responderOk(res, {
      id: data.id,
      nombre: data.nombre_usuario,
      rol: data.rol,
      token
    });
  } catch (error) {
    responderErrorInterno(res, 'Error en login:', error);
  }
};

// ==========================================
// POST: Crear nuevo usuario (activo = false)
// Público: siempre rol empleado.
// Admin autenticado: puede elegir rol.
// ==========================================
const crearUsuario = async (req, res) => {
  try {
    const { nombre_usuario, contrasena, rol, nombre, apellido, email } = req.body || {};

    if (typeof nombre_usuario !== 'string' || typeof contrasena !== 'string' ||
        !nombre_usuario.trim() || !contrasena) {
      return responderError(res, 400, 'Usuario y contraseña son obligatorios');
    }

    const nombreUsuario = nombre_usuario.trim();

    if (nombreUsuario.length < MIN_USUARIO) {
      return responderError(res, 400, `El usuario debe tener al menos ${MIN_USUARIO} caracteres`);
    }

    if (contrasena.length < MIN_CONTRASENA) {
      return responderError(res, 400, `La contraseña debe tener al menos ${MIN_CONTRASENA} caracteres`);
    }

    if (email && !emailValido(email)) {
      return responderError(res, 400, 'Email inválido');
    }

    const esAdmin = req.usuario?.rol === 'administrador';
    const rolSolicitado = ROLES_VALIDOS.includes(rol) ? rol : 'empleado';
    const rolFinal = esAdmin ? rolSolicitado : 'empleado';

    const { data: existente, error: checkError } = await supabaseInventario
      .from('usuarios')
      .select('id')
      .eq('nombre_usuario', nombreUsuario)
      .maybeSingle();

    if (checkError) throw checkError;

    if (existente) {
      return responderError(res, 409, 'Este nombre de usuario ya está registrado');
    }

    if (email) {
      const { data: emailExistente, error: emailError } = await supabaseInventario
        .from('usuarios')
        .select('id')
        .eq('email', email)
        .maybeSingle();

      if (emailError) throw emailError;

      if (emailExistente) {
        return responderError(res, 409, 'Este email ya está registrado');
      }
    }

    const hash = await bcrypt.hash(contrasena, SALT_ROUNDS);

    const { data, error } = await supabaseInventario
      .from('usuarios')
      .insert({
        nombre_usuario: nombreUsuario,
        contrasena: hash,
        rol: rolFinal,
        nombre: nombre || '',
        apellido: apellido || '',
        email: email || '',
        activo: false
      })
      .select('id, nombre_usuario, rol, activo, nombre, apellido, email, fecha_creacion')
      .single();

    if (error) throw error;

    responderOk(res, data, {
      status: 201,
      message: 'Usuario registrado. Espera la aprobación de un administrador.'
    });
  } catch (error) {
    responderErrorInterno(res, 'Error al crear usuario:', error);
  }
};

// ==========================================
// PUT: Actualizar usuario (admin) - solo campos permitidos
// ==========================================
const actualizarUsuario = async (req, res) => {
  try {
    const { id } = req.params;
    const body = req.body || {};

    const { data: actual, error: findError } = await supabaseInventario
      .from('usuarios')
      .select('id, nombre_usuario, rol, activo')
      .eq('id', id)
      .maybeSingle();

    if (findError) throw findError;

    if (!actual) {
      return responderError(res, 404, 'Usuario no encontrado');
    }

    const datosActualizar = {};

    if (body.nombre !== undefined) datosActualizar.nombre = String(body.nombre);
    if (body.apellido !== undefined) datosActualizar.apellido = String(body.apellido);

    if (body.email !== undefined) {
      if (body.email && !emailValido(body.email)) {
        return responderError(res, 400, 'Email inválido');
      }
      datosActualizar.email = body.email || '';
    }

    if (body.rol !== undefined) {
      if (!ROLES_VALIDOS.includes(body.rol)) {
        return responderError(res, 400, 'Rol inválido');
      }
      if (actual.nombre_usuario === 'admin' && body.rol !== 'administrador') {
        return responderError(res, 400, 'No se puede quitar el rol administrador al usuario admin');
      }
      datosActualizar.rol = body.rol;
    }

    if (body.activo !== undefined) {
      if (typeof body.activo !== 'boolean') {
        return responderError(res, 400, 'El campo activo debe ser booleano');
      }
      if (actual.nombre_usuario === 'admin' && body.activo === false) {
        return responderError(res, 400, 'No se puede desactivar al usuario admin');
      }
      datosActualizar.activo = body.activo;
    }

    if (body.contrasena !== undefined && body.contrasena !== '') {
      if (typeof body.contrasena !== 'string' || body.contrasena.length < MIN_CONTRASENA) {
        return responderError(res, 400, `La contraseña debe tener al menos ${MIN_CONTRASENA} caracteres`);
      }
      datosActualizar.contrasena = await bcrypt.hash(body.contrasena, SALT_ROUNDS);
    }

    if (Object.keys(datosActualizar).length === 0) {
      return responderError(res, 400, 'No hay campos válidos para actualizar');
    }

    const { data, error } = await supabaseInventario
      .from('usuarios')
      .update(datosActualizar)
      .eq('id', id)
      .select('id, nombre_usuario, rol, activo, nombre, apellido, email, fecha_creacion')
      .single();

    if (error) throw error;

    responderOk(res, data);
  } catch (error) {
    responderErrorInterno(res, 'Error al actualizar usuario:', error);
  }
};

// ==========================================
// DELETE: Eliminar usuario (admin)
// ==========================================
const eliminarUsuario = async (req, res) => {
  try {
    const { id } = req.params;

    const { data: actual, error: findError } = await supabaseInventario
      .from('usuarios')
      .select('id, nombre_usuario')
      .eq('id', id)
      .maybeSingle();

    if (findError) throw findError;

    if (!actual) {
      return responderError(res, 404, 'Usuario no encontrado');
    }

    if (actual.nombre_usuario === 'admin') {
      return responderError(res, 400, 'No se puede eliminar al usuario admin');
    }

    const { error } = await supabaseInventario
      .from('usuarios')
      .delete()
      .eq('id', id);

    if (error) throw error;
    responderOk(res, undefined, { message: 'Usuario eliminado' });
  } catch (error) {
    responderErrorInterno(res, 'Error al eliminar usuario:', error);
  }
};

module.exports = {
  obtenerUsuarios,
  obtenerUsuariosPendientes,
  loginUsuario,
  crearUsuario,
  actualizarUsuario,
  eliminarUsuario
};
