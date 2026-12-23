const responderOk = (res, data, { status = 200, message, ...extra } = {}) => {
  const body = { success: true };

  if (message !== undefined) body.message = message;
  if (data !== undefined) body.data = data;
  Object.assign(body, extra);

  return res.status(status).json(body);
};

const responderError = (res, status, error, extra = {}) => {
  return res.status(status).json({ success: false, error, ...extra });
};

// Loguea el detalle real en el servidor y devuelve un mensaje genérico al cliente
const responderErrorInterno = (res, contexto, error) => {
  console.error(contexto, error);
  return responderError(res, 500, 'Error interno del servidor');
};

module.exports = { responderOk, responderError, responderErrorInterno };
