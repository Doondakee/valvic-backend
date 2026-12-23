const { supabaseGomeria } = require('../config/supabase');
const { responderOk, responderError, responderErrorInterno } = require('../utils/respuesta');

const CAMPOS_TEXTO = [
  'modelo_auto', 'fecha', 'atendidox',
  'aceite', 'filtro_aceite', 'filtro_aire',
  'filtro_nafta', 'ultimo_cambio_filtro_nafta',
  'filtro_gasoil', 'ultimo_cambio_filtro_gasoil',
  'filtro_habitaculo', 'fecha_cambio_filtro_habitaculo',
  'diferencial', 'caja',
  'otros1', 'otros2', 'otros3',
  'observaciones'
];

const CAMPOS_NUMERO = [
  'kilometraje', 'total_litros_aceite', 'proxima_visita_km',
  'precio_aceite', 'precio_filtro_aceite', 'precio_filtro_aire',
  'precio_filtro_nafta', 'precio_filtro_gasoil', 'precio_filtro_habitaculo',
  'precio_diferencial', 'precio_caja', 'total',
  'otros1_precio', 'otros2_precio', 'otros3_precio'
];

const CAMPOS_CHECK = [
  'check_aceite', 'check_filtro_aceite', 'check_filtro_aire',
  'check_filtro_nafta', 'check_filtro_gasoil', 'check_filtro_habitaculo',
  'check_diferencial', 'check_caja',
  'otros1_check', 'otros2_check', 'otros3_check'
];

const valorONulo = (valor) => (valor === '' || valor === null || valor === undefined ? null : valor);
const valorOFalse = (valor) => valor || false;

// Campos que puede ver el cliente desde la vista pública (sin sesión de personal)
const CAMPOS_PUBLICOS_CLIENTE = [
  'patente', 'fecha', 'kilometraje', 'aceite', 'proxima_visita_km',
  'check_filtro_aceite', 'check_filtro_aire', 'check_filtro_nafta',
  'check_filtro_gasoil', 'check_filtro_habitaculo',
  'check_diferencial', 'check_caja',
  'otros1', 'otros2', 'otros3',
  'otros1_check', 'otros2_check', 'otros3_check'
];

const datosPublicosCliente = (cliente) => {
  const publico = {};
  for (const campo of CAMPOS_PUBLICOS_CLIENTE) publico[campo] = cliente[campo];
  return publico;
};

// ==========================================
// GET: Obtener todas las patentes
// ==========================================
const obtenerPatentes = async (req, res) => {
  try {
    const { data, error } = await supabaseGomeria
      .from('patentes')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;

    responderOk(res, data);
  } catch (error) {
    responderErrorInterno(res, 'Error al obtener patentes:', error);
  }
};

// ==========================================
// GET: Obtener todos los clientes (con todos los datos)
// ==========================================
const obtenerClientes = async (req, res) => {
  try {
    const { data, error } = await supabaseGomeria
      .from('clientes')
      .select('*')
      .order('fecha', { ascending: false, nullsFirst: true });

    if (error) throw error;

    responderOk(res, data);
  } catch (error) {
    responderErrorInterno(res, 'Error al obtener clientes:', error);
  }
};

// ==========================================
// GET: Obtener un cliente por patente
// ==========================================
const obtenerClientePorPatente = async (req, res) => {
  try {
    const { patente } = req.params;

    const { data, error } = await supabaseGomeria
      .from('clientes')
      .select('*')
      .eq('patente', patente.toUpperCase())
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        return responderError(res, 404, `No se encontró el cliente con patente ${patente}`);
      }
      throw error;
    }

    // Sin sesión de personal: solo se devuelven los datos que muestra la vista pública
    const respuesta = req.usuario ? data : datosPublicosCliente(data);
    responderOk(res, respuesta);
  } catch (error) {
    responderErrorInterno(res, 'Error al obtener cliente:', error);
  }
};

// ==========================================
// POST: Crear una nueva patente
// ==========================================
const crearPatente = async (req, res) => {
  try {
    const { patente } = req.body;

    if (!patente || !patente.trim()) {
      return responderError(res, 400, 'La patente es obligatoria');
    }

    const patenteUpper = patente.toUpperCase().trim();

    const { data: existente, error: checkError } = await supabaseGomeria
      .from('patentes')
      .select('patente')
      .eq('patente', patenteUpper)
      .maybeSingle();

    if (checkError) throw checkError;

    if (existente) {
      return responderError(res, 409, `La patente ${patenteUpper} ya existe`);
    }

    const { data, error } = await supabaseGomeria
      .from('patentes')
      .insert({ patente: patenteUpper })
      .select()
      .single();

    if (error) throw error;

    const { data: cliente, error: clienteError } = await supabaseGomeria
      .from('clientes')
      .select('*')
      .eq('patente', patenteUpper)
      .maybeSingle();

    if (clienteError) {
      console.warn('Trigger no creó el cliente automáticamente:', clienteError);
    }

    responderOk(res, { patente: data, cliente: cliente || null }, {
      status: 201,
      message: `Patente ${patenteUpper} creada exitosamente`
    });
  } catch (error) {
    responderErrorInterno(res, 'Error al crear patente:', error);
  }
};

// ==========================================
// PUT: Actualizar todos los datos de un cliente
// ==========================================
const actualizarCliente = async (req, res) => {
  try {
    const { patente } = req.params;
    const patenteUpper = patente.toUpperCase();

    const { data: existe, error: checkError } = await supabaseGomeria
      .from('clientes')
      .select('patente')
      .eq('patente', patenteUpper)
      .maybeSingle();

    if (checkError) throw checkError;

    if (!existe) {
      return responderError(res, 404, `No se encontró el cliente con patente ${patente}`);
    }

    const datosActualizar = {};

    for (const campo of CAMPOS_TEXTO) {
      if (req.body[campo] !== undefined) datosActualizar[campo] = valorONulo(req.body[campo]);
    }

    for (const campo of CAMPOS_NUMERO) {
      if (req.body[campo] !== undefined) datosActualizar[campo] = valorONulo(req.body[campo]);
    }

    for (const campo of CAMPOS_CHECK) {
      if (req.body[campo] !== undefined) datosActualizar[campo] = valorOFalse(req.body[campo]);
    }

    datosActualizar.updated_at = new Date().toISOString();

    const { data, error } = await supabaseGomeria
      .from('clientes')
      .update(datosActualizar)
      .eq('patente', patenteUpper)
      .select()
      .single();

    if (error) throw error;

    responderOk(res, data, {
      message: `Cliente ${patenteUpper} actualizado exitosamente`
    });
  } catch (error) {
    responderErrorInterno(res, 'Error al actualizar cliente:', error);
  }
};

// ==========================================
// DELETE: Eliminar una patente y su cliente (CASCADE)
// ==========================================
const eliminarPatente = async (req, res) => {
  try {
    const { patente } = req.params;
    const patenteUpper = patente.toUpperCase();

    const { data: existe, error: checkError } = await supabaseGomeria
      .from('patentes')
      .select('patente')
      .eq('patente', patenteUpper)
      .maybeSingle();

    if (checkError) throw checkError;

    if (!existe) {
      return responderError(res, 404, `No se encontró la patente ${patente}`);
    }

    const { error } = await supabaseGomeria
      .from('patentes')
      .delete()
      .eq('patente', patenteUpper);

    if (error) throw error;

    responderOk(res, undefined, {
      message: `Patente ${patenteUpper} y su cliente asociado eliminados exitosamente`
    });
  } catch (error) {
    responderErrorInterno(res, 'Error al eliminar patente:', error);
  }
};

module.exports = {
  obtenerPatentes,
  obtenerClientes,
  obtenerClientePorPatente,
  crearPatente,
  actualizarCliente,
  eliminarPatente
};
