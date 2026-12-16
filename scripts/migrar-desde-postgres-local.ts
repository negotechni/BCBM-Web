/**
 * Importador reproducible: PostgreSQL local (BCBM_Systems escritorio) -> Supabase BCBM
 *
 * Características:
 * - Preserva los IDs originales y actualiza todas las secuencias SERIAL.
 * - Respeta el orden de dependencias foráneas (14 tablas, incluyendo asignacion legada).
 * - Idempotente (ON CONFLICT DO NOTHING) para evitar pérdida o duplicación de datos.
 * - Crea identidades reales en Supabase Auth para cada usuario operativo migrado
 *   generando contraseñas temporales únicas (NO reutiliza hashes de demostración).
 *
 * Uso:
 *   SOURCE_DATABASE_URL="postgresql://..." \
 *   TARGET_DATABASE_URL="postgresql://..." \
 *   NEXT_PUBLIC_SUPABASE_URL="https://<ref>.supabase.co" \
 *   SUPABASE_SERVICE_ROLE_KEY="..." \
 *   npx tsx scripts/migrar-desde-postgres-local.ts
 */

import crypto from 'crypto';
import { Client } from 'pg';
import { createClient } from '@supabase/supabase-js';

const TABLES_IN_ORDER = [
  'opcion_catalogo',
  'tipo_emergencia',
  'bombero',
  'unidad',
  'operador_unidad',
  'usuario',
  'emergencia',
  'asignacion',
  'equipo',
  'dotacion_equipo',
  'mantenimiento_equipo',
  'otro_servicio',
  'salida_unidad',
  'salida_participante',
] as const;

const SERIAL_TABLES = [
  'opcion_catalogo',
  'tipo_emergencia',
  'bombero',
  'unidad',
  'usuario',
  'emergencia',
  'asignacion',
  'equipo',
  'dotacion_equipo',
  'mantenimiento_equipo',
  'otro_servicio',
  'salida_unidad',
] as const;

async function main() {
  const sourceUrl = process.env.SOURCE_DATABASE_URL;
  const targetUrl = process.env.TARGET_DATABASE_URL;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const domain = process.env.BCBM_AUTH_EMAIL_DOMAIN || 'bcbm.local';

  if (!sourceUrl || !targetUrl || !supabaseUrl || !serviceKey) {
    console.error(
      'Define SOURCE_DATABASE_URL, TARGET_DATABASE_URL, NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY.',
    );
    process.exit(1);
  }

  const src = new Client({ connectionString: sourceUrl });
  const dst = new Client({ connectionString: targetUrl, ssl: { rejectUnauthorized: false } });
  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  await src.connect();
  await dst.connect();

  try {
    await dst.query('BEGIN');

    for (const table of TABLES_IN_ORDER) {
      const { rows } = await src.query(`SELECT * FROM public.${table}`);
      if (rows.length === 0) {
        console.log(`[${table}] 0 filas en origen.`);
        continue;
      }

      let inserted = 0;
      for (const row of rows) {
        // Nunca copiar hashes de contraseñas a Supabase; se provisiona Supabase Auth al final.
        const entries = Object.entries(row).filter(([k]) => !(table === 'usuario' && k === 'password_hash'));
        const cols = entries.map(([k]) => `"${k}"`).join(', ');
        const params = entries.map((_, idx) => `$${idx + 1}`).join(', ');
        const values = entries.map(([, v]) => v);

        const res = await dst.query(
          `INSERT INTO public.${table} (${cols}) VALUES (${params}) ON CONFLICT DO NOTHING`,
          values,
        );
        inserted += res.rowCount ?? 0;
      }
      console.log(`[${table}] ${rows.length} leídas, ${inserted} insertadas.`);
    }

    // Sincronizar secuencias SERIAL al máximo ID existente
    for (const table of SERIAL_TABLES) {
      await dst.query(
        `SELECT setval(pg_get_serial_sequence('public.${table}', 'id'), COALESCE((SELECT MAX(id) FROM public.${table}), 1), (SELECT COUNT(*) > 0 FROM public.${table}))`,
      );
    }

    await dst.query('COMMIT');
    console.log('Datos relacionales y secuencias migrados correctamente.');

    // Provisionar identidades en Supabase Auth para usuarios sin auth_user_id
    const { rows: sinAuth } = await dst.query<{ id: number; username: string; email: string | null }>(
      `SELECT id, username, email FROM public.usuario WHERE auth_user_id IS NULL ORDER BY id`,
    );

    for (const u of sinAuth) {
      const slug = u.username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '_');
      const email = u.email || `${slug}@${domain}`;
      const tempPassword = `BCBM-${crypto.randomBytes(12).toString('base64url')}!9`;

      const { data: created, error } = await supabase.auth.admin.createUser({
        email,
        password: tempPassword,
        email_confirm: true,
        user_metadata: { username: u.username, migrated: true },
      });
      if (error || !created.user) {
        console.error(`[Auth] Error creando ${u.username}: ${error?.message}`);
        continue;
      }

      await dst.query(
        `UPDATE public.usuario SET auth_user_id = $1, email = $2 WHERE id = $3`,
        [created.user.id, email, u.id],
      );
      console.log(
        `[Auth] Provisionado ${u.username} (${email}). Restablece o asigna contraseña definitiva desde Usuarios.`,
      );
    }
  } catch (err) {
    await dst.query('ROLLBACK');
    throw err;
  } finally {
    await src.end();
    await dst.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
