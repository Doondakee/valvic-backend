const { supabaseInventario } = require('../config/supabase');
const { responderOk, responderError, responderErrorInterno } = require('../utils/respuesta');

// ==========================================
// GET: Obtener productos (opcional ?categoria=)
// ==========================================
const obtenerProductos = async (req, res) => {
  try {
    const { categoria } = req.query;
    let productos = [];
    let pagina = 0;
    const tamanoPagina = 1000;
    let hayMas = true;

    while (hayMas) {
      const desde = pagina * tamanoPagina;
      const hasta = desde + tamanoPagina - 1;

      let query = supabaseInventario
        .from('productos')
        .select('*');

      if (categoria) {
        query = query.eq('categoria', categoria);
      }

      const { data, error } = await query
        .order('categoria', { ascending: true })
        .order('producto', { ascending: true })
        .range(desde, hasta);

      if (error) {
        console.error(`Error en página ${pagina}:`, error);
        throw error;
      }

      if (data.length === 0) {
        hayMas = false;
      } else {
        productos = productos.concat(data);
        pagina++;
        if (data.length < tamanoPagina) hayMas = false;
      }
    }

    responderOk(res, productos);
  } catch (error) {
    responderErrorInterno(res, 'Error en GET /api/productos:', error);
  }
};

// ==========================================
// GET: Verificar si un código ya existe
// ==========================================
const verificarCodigo = async (req, res) => {
  try {
    const { codigo } = req.query;

    if (!codigo || !codigo.trim()) {
      return responderError(res, 400, 'El código es obligatorio');
    }

    // Escapar comodines de LIKE para comparar el código de forma literal
    const patron = codigo.trim().replace(/[\\%_]/g, '\\$&');

    const { data, error } = await supabaseInventario
      .from('productos')
      .select('id')
      .ilike('codigo', patron)
      .limit(1);

    if (error) throw error;

    responderOk(res, { existe: data.length > 0 });
  } catch (error) {
    responderErrorInterno(res, 'Error al verificar código:', error);
  }
};

// ==========================================
// GET: Obtener un producto por ID
// ==========================================
const obtenerProductoPorId = async (req, res) => {
  try {
    const { id } = req.params;
    const { data, error } = await supabaseInventario
      .from('productos')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        return responderError(res, 404, 'Producto no encontrado');
      }
      throw error;
    }

    responderOk(res, data);
  } catch (error) {
    responderErrorInterno(res, 'Error al obtener producto:', error);
  }
};

// ==========================================
// PUT: Actualizar múltiples productos en lote (BATCH)
// ==========================================
const actualizarProductosBatch = async (req, res) => {
  try {
    const { productos } = req.body;

    if (!Array.isArray(productos) || productos.length === 0) {
      return responderError(res, 400, 'Se requiere un array de productos');
    }

    console.log(`Actualizando ${productos.length} productos en lote...`);

    // Mapa categoria -> id_categoria para mantener ambos campos sincronizados
    const { data: categorias, error: catError } = await supabaseInventario
      .from('categorias')
      .select('id_categoria, categoria');

    if (catError) throw catError;

    const idsPorCategoria = new Map(categorias.map(c => [c.categoria, c.id_categoria]));

    const TAMANO_LOTE = 20;
    const resultados = [];

    for (let i = 0; i < productos.length; i += TAMANO_LOTE) {
      const lote = productos.slice(i, i + TAMANO_LOTE);

      const resultadosLote = await Promise.all(
        lote.map(async ({ id, ...datos }) => {
          try {
            const datosActualizar = {
              producto: datos.producto,
              contenido: datos.contenido || '',
              precio: datos.precio || 0,
              stock: datos.stock || 0,
              codigo: datos.codigo || '',
              vehiculo: datos.vehiculo || '',
              detalle: datos.detalle || '',
              precio_contado: datos.precio_contado || 0,
              precio_colocado: datos.precio_colocado || 0,
              fecha_actualizacion: new Date()
            };

            if (datos.categoria !== undefined) {
              datosActualizar.categoria = datos.categoria;
              const idCategoria = idsPorCategoria.get(datos.categoria);
              if (idCategoria !== undefined) datosActualizar.id_categoria = idCategoria;
            }

            const { data, error } = await supabaseInventario
              .from('productos')
              .update(datosActualizar)
              .eq('id', id)
              .select()
              .single();

            if (error) {
              responderErrorInterno(res, `Error actualizando producto ${id}:`, error.message);
              return { id, success: false, error: error.message };
            }
            return { id, success: true, data };
          } catch (err) {
            return { id, success: false, error: err.message };
          }
        })
      );

      resultados.push(...resultadosLote);
    }

    const exitos = resultados.filter(r => r.success);
    const errores = resultados.filter(r => !r.success);

    console.log(`${exitos.length} actualizados, ${errores.length} errores`);

    if (errores.length > 0) {
      console.warn('Errores en batch update:', errores.map(e => `${e.id}: ${e.error}`).join(', '));
      return responderError(
        res,
        207,
        `${exitos.length} productos actualizados, ${errores.length} con errores`,
        { data: { exitos: exitos.length, errores: errores.map(e => ({ id: e.id })) } }
      );
    }

    responderOk(res, { exitos: exitos.length, errores: [] }, {
      message: `${exitos.length} productos actualizados`
    });
  } catch (error) {
    responderErrorInterno(res, 'Error en batch update:', error);
  }
};

// ==========================================
// POST: Crear nuevo producto
// ==========================================
const crearProducto = async (req, res) => {
  try {
    const {
      categoria,
      producto,
      contenido,
      precio,
      stock,
      codigo,
      vehiculo,
      detalle,
      precio_contado,
      precio_colocado
    } = req.body;

    const { data: categoriaData, error: catError } = await supabaseInventario
      .from('categorias')
      .select('id_categoria')
      .eq('categoria', categoria)
      .single();

    if (catError || !categoriaData) {
      return responderError(res, 400, `La categoría "${categoria}" no existe en la tabla categorias`);
    }

    const { data, error } = await supabaseInventario
      .from('productos')
      .insert({
        id_categoria: categoriaData.id_categoria,
        categoria,
        producto,
        contenido: contenido || '',
        precio: precio || 0,
        stock: stock || 0,
        codigo: codigo || '',
        vehiculo: vehiculo || '',
        detalle: detalle || '',
        precio_contado: precio_contado || 0,
        precio_colocado: precio_colocado || 0,
        fecha_actualizacion: new Date()
      })
      .select()
      .single();

    if (error) throw error;
    responderOk(res, data, { status: 201 });
  } catch (error) {
    responderErrorInterno(res, 'Error al crear producto:', error);
  }
};

// ==========================================
// PUT: Actualizar producto individual
// ==========================================
const actualizarProducto = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      categoria,
      producto,
      contenido,
      precio,
      stock,
      codigo,
      vehiculo,
      detalle,
      precio_contado,
      precio_colocado
    } = req.body;

    let idCategoria = null;
    if (categoria) {
      const { data: categoriaData, error: catError } = await supabaseInventario
        .from('categorias')
        .select('id_categoria')
        .eq('categoria', categoria)
        .single();

      if (catError || !categoriaData) {
        return responderError(res, 400, `La categoría "${categoria}" no existe`);
      }
      idCategoria = categoriaData.id_categoria;
    }

    const datosActualizar = {
      producto,
      contenido: contenido || '',
      precio: precio || 0,
      stock: stock || 0,
      codigo: codigo || '',
      vehiculo: vehiculo || '',
      detalle: detalle || '',
      precio_contado: precio_contado || 0,
      precio_colocado: precio_colocado || 0,
      fecha_actualizacion: new Date()
    };

    if (idCategoria) {
      datosActualizar.id_categoria = idCategoria;
      datosActualizar.categoria = categoria;
    }

    const { data, error } = await supabaseInventario
      .from('productos')
      .update(datosActualizar)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        return responderError(res, 404, 'Producto no encontrado');
      }
      throw error;
    }

    responderOk(res, data);
  } catch (error) {
    responderErrorInterno(res, 'Error al actualizar producto:', error);
  }
};

// ==========================================
// PATCH: Actualizar stock (vender)
// Actualización atómica con compare-and-swap:
// solo escribe si el stock no cambió desde que lo leyó.
// ==========================================
const actualizarStock = async (req, res) => {
  try {
    const { id } = req.params;
    const { cantidad } = req.body;

    const cantidadNumerica = Number(cantidad);
    if (!Number.isFinite(cantidadNumerica)) {
      return responderError(res, 400, 'La cantidad debe ser un número válido');
    }

    const MAX_INTENTOS = 5;

    for (let intento = 0; intento < MAX_INTENTOS; intento++) {
      const { data: producto, error: fetchError } = await supabaseInventario
        .from('productos')
        .select('stock')
        .eq('id', id)
        .single();

      if (fetchError) {
        if (fetchError.code === 'PGRST116') {
          return responderError(res, 404, 'Producto no encontrado');
        }
        throw fetchError;
      }

      const stockActual = Number(producto.stock ?? 0);
      const nuevoStock = stockActual + cantidadNumerica;

      if (nuevoStock < 0) {
        return responderError(res, 400, 'Stock insuficiente');
      }

      let updateQuery = supabaseInventario
        .from('productos')
        .update({
          stock: nuevoStock,
          fecha_actualizacion: new Date()
        })
        .eq('id', id);

      updateQuery = producto.stock === null
        ? updateQuery.is('stock', null)
        : updateQuery.eq('stock', producto.stock);

      const { data: actualizados, error } = await updateQuery.select();

      if (error) throw error;

      if (actualizados && actualizados.length > 0) {
        return responderOk(res, actualizados[0]);
      }
      // El stock cambió entre la lectura y la escritura: reintentamos
    }

    responderError(res, 409, 'No se pudo actualizar el stock por concurrencia. Intentá nuevamente.');
  } catch (error) {
    responderErrorInterno(res, 'Error al actualizar stock:', error);
  }
};

// ==========================================
// DELETE: Eliminar producto
// ==========================================
const eliminarProducto = async (req, res) => {
  try {
    const { id } = req.params;
    const { data, error } = await supabaseInventario
      .from('productos')
      .delete()
      .eq('id', id)
      .select('id');

    if (error) throw error;

    if (!data || data.length === 0) {
      return responderError(res, 404, 'Producto no encontrado');
    }

    responderOk(res, undefined, { message: 'Producto eliminado' });
  } catch (error) {
    responderErrorInterno(res, 'Error al eliminar producto:', error);
  }
};

module.exports = {
  obtenerProductos,
  verificarCodigo,
  obtenerProductoPorId,
  actualizarProductosBatch,
  crearProducto,
  actualizarProducto,
  actualizarStock,
  eliminarProducto
};
