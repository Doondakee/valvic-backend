/**
 * Script opcional para migrar contraseñas en texto plano de la tabla "usuarios"
 * a hashes bcrypt. El login también las migra automáticamente al iniciar sesión.
 *
 * Uso: npm run migrar-passwords
 */
const bcrypt = require('bcryptjs');
const { supabaseInventario } = require('../config/supabase');

const SALT_ROUNDS = 10;

const ejecutar = async () => {
  const { data: usuarios, error } = await supabaseInventario
    .from('usuarios')
    .select('id, nombre_usuario, contrasena');

  if (error) throw error;

  let migrados = 0;
  const pendientes = usuarios.filter(u => typeof u.contrasena === 'string' && !/^\$2[aby]?\$/.test(u.contrasena));

  for (const usuario of pendientes) {
    const hash = await bcrypt.hash(usuario.contrasena, SALT_ROUNDS);
    const { error: updateError } = await supabaseInventario
      .from('usuarios')
      .update({ contrasena: hash })
      .eq('id', usuario.id);

    if (updateError) {
      console.error(`Error migrando usuario ${usuario.nombre_usuario}:`, updateError);
    } else {
      migrados++;
    }
  }

  console.log(`Contraseñas migradas a bcrypt: ${migrados} de ${pendientes.length} pendientes.`);
};

ejecutar()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Error al migrar contraseñas:', error);
    process.exit(1);
  });
