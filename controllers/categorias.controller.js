const { supabaseInventario } = require('../config/supabase');
const { responderOk, responderError, responderErrorInterno } = require('../utils/respuesta');

const CAMPOS_CATEGORIA = 'id_categoria, categoria, fecha_creacion';

// ==========================================
// GET: Obtener todas las categorías (solo nombres)
// ==========================================
const obtenerCategorias = async (req, res) => {
  try {
    const { data, error } = await supabaseInventario
      .from('categorias')
      .select(CAMPOS_CATEGORIA)
      .order('categoria', { ascending: true });

    if (error) throw error;

    responderOk(res, data.map(c => c.categoria));
  } catch (error) {
    responderErrorInterno(res, 'Error al obtener categorías:', error);
  }
};

// ==========================================
// GET: Obtener categorías con ID (para edición)
// ==========================================
const obtenerCategoriasCompleto = async (req, res) => {
  try {
    const { data, error } = await supabaseInventario
      .from('categorias')
      .select(CAMPOS_CATEGORIA)
      .order('categoria', { ascending: true });

    if (error) throw error;
    responderOk(res, data);
  } catch (error) {
    responderErrorInterno(res, 'Error al obtener categorías completas:', error);
  }
};

// ==========================================
// POST: Crear nueva categoría
// ==========================================
const crearCategoria = async (req, res) => {
  try {
    const { nombre } = req.body;

    if (!nombre || !nombre.trim()) {
      return responderError(res, 400, 'El nombre de la categoría es obligatorio');
    }

    const nombreTrimmed = nombre.trim();

    const { data: existente, error: checkError } = await supabaseInventario
      .from('categorias')
      .select('id_categoria')
      .ilike('categoria', nombreTrimmed);

    if (checkError) throw checkError;

    if (existente && existente.length > 0) {
      return responderError(res, 409, 'La categoría ya existe');
    }

    const { data, error } = await supabaseInventario
      .from('categorias')
      .insert({ categoria: nombreTrimmed })
      .select(CAMPOS_CATEGORIA)
      .single();

    if (error) throw error;

    responderOk(res, data, {
      status: 201,
      message: `Categoría "${nombreTrimmed}" creada exitosamente`
    });
  } catch (error) {
    responderErrorInterno(res, 'Error al crear categoría:', error);
  }
};

// ==========================================
// PUT: Editar categoría
// ==========================================
const editarCategoria = async (req, res) => {
  try {
    const { id } = req.params;
    const { categoria } = req.body;

    if (!categoria || !categoria.trim()) {
      return responderError(res, 400, 'El nombre de la categoría es obligatorio');
    }

    const nombreTrimmed = categoria.trim();

    const { data: existente, error: findError } = await supabaseInventario
      .from('categorias')
      .select('id_categoria, categoria')
      .eq('id_categoria', id)
      .single();

    if (findError || !existente) {
      return responderError(res, 404, 'Categoría no encontrada');
    }

    const { data: duplicado, error: dupError } = await supabaseInventario
      .from('categorias')
      .select('id_categoria')
      .ilike('categoria', nombreTrimmed)
      .neq('id_categoria', id);

    if (dupError) throw dupError;

    if (duplicado && duplicado.length > 0) {
      return responderError(res, 409, 'Ya existe una categoría con ese nombre');
    }

    const { data, error } = await supabaseInventario
      .from('categorias')
      .update({ categoria: nombreTrimmed })
      .eq('id_categoria', id)
      .select(CAMPOS_CATEGORIA)
      .single();

    if (error) throw error;

    const { error: updateError } = await supabaseInventario
      .from('productos')
      .update({ categoria: nombreTrimmed })
      .eq('categoria', existente.categoria);

    if (updateError) {
      // Compensación: si falla la actualización de productos, revertimos la categoría
      const { error: rollbackError } = await supabaseInventario
        .from('categorias')
        .update({ categoria: existente.categoria })
        .eq('id_categoria', id);

      if (rollbackError) {
        responderErrorInterno(res, 'No se pudo revertir la categoría tras el fallo:', rollbackError);
      }

      throw updateError;
    }

    responderOk(res, data, { message: 'Categoría actualizada exitosamente' });
  } catch (error) {
    responderErrorInterno(res, 'Error al actualizar categoría:', error);
  }
};

// ==========================================
// DELETE: Eliminar categoría
// ==========================================
const eliminarCategoria = async (req, res) => {
  try {
    const { id } = req.params;

    const { data: categoria, error: findError } = await supabaseInventario
      .from('categorias')
      .select('categoria')
      .eq('id_categoria', id)
      .single();

    if (findError || !categoria) {
      return responderError(res, 404, 'Categoría no encontrada');
    }

    const { data: productos, error: checkError } = await supabaseInventario
      .from('productos')
      .select('id')
      .eq('categoria', categoria.categoria)
      .limit(1);

    if (checkError) throw checkError;

    if (productos && productos.length > 0) {
      return responderError(
        res,
        400,
        `No se puede eliminar la categoría "${categoria.categoria}" porque tiene productos asociados`,
        { tieneProductos: true }
      );
    }

    const { error } = await supabaseInventario
      .from('categorias')
      .delete()
      .eq('id_categoria', id);

    if (error) throw error;

    responderOk(res, undefined, {
      message: `Categoría "${categoria.categoria}" eliminada exitosamente`
    });
  } catch (error) {
    responderErrorInterno(res, 'Error al eliminar categoría:', error);
  }
};

module.exports = {
  obtenerCategorias,
  obtenerCategoriasCompleto,
  crearCategoria,
  editarCategoria,
  eliminarCategoria
};
