import { cache } from 'react';
import type { Rol, SesionActiva } from '@/lib/domain/types';
import { HttpError } from './errors';
import { createServerSupabaseClient, createServiceRoleClient } from './server';

/** Genera el correo interno determinístico para cuentas creadas por username en Supabase Auth */
export function emailInternoParaUsuario(username: string): string {
  const domain = (process.env.BCBM_AUTH_EMAIL_DOMAIN || 'bcbm.local').trim();
  const slug = username
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9._-]/g, '_');
  return `${slug}@${domain}`;
}

/**
 * Revalida la sesión actual contra Supabase Auth + tablas `usuario` y `bombero`.
 * Rechaza cuentas inactivas y personal dado de baja (equivalente a Acceso.usuario).
 */
export const obtenerSesionActiva = cache(async (): Promise<SesionActiva | null> => {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) return null;

    const admin = createServiceRoleClient();
    const { data: perfil, error } = await admin
      .from('usuario')
      .select('id, username, rol, bombero_id, activo, email, auth_user_id, bombero:bombero_id(estado)')
      .eq('auth_user_id', user.id)
      .maybeSingle();

    if (error || !perfil || !perfil.activo) return null;

    const bomberoRel = Array.isArray(perfil.bombero) ? perfil.bombero[0] : perfil.bombero;
    if (bomberoRel && bomberoRel.estado === 'DE_BAJA') {
      return null;
    }

    return {
      id: perfil.id,
      authUserId: user.id,
      username: perfil.username,
      rol: perfil.rol as Rol,
      bomberoId: perfil.bombero_id,
      activo: perfil.activo,
      email: perfil.email ?? user.email ?? null,
    };
  } catch {
    return null;
  }
});

/** Exige sesión activa y (opcionalmente) uno de los roles permitidos */
export async function exigirSesion(roles?: Rol[]) {
  const sesion = await obtenerSesionActiva();
  if (!sesion) {
    throw new HttpError(401, 'La sesión ya no tiene acceso. Inicia sesión nuevamente.');
  }
  if (roles && !roles.includes(sesion.rol)) {
    const msg =
      roles.length === 1 && roles[0] === 'ADMIN'
        ? 'Esta operación requiere el rol ADMIN.'
        : 'Se requiere acceso de administración o despacho.';
    throw new HttpError(403, msg);
  }
  const supabase = await createServerSupabaseClient();
  return { sesion, supabase };
}
