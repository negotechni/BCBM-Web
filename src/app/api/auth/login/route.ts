import { NextResponse } from 'next/server';
import { emailInternoParaUsuario } from '@/lib/supabase/auth';
import { HttpError, jsonError } from '@/lib/supabase/errors';
import { createServerSupabaseClient, createServiceRoleClient } from '@/lib/supabase/server';

const ERROR_CREDENCIALES = 'Credenciales incorrectas o cuenta inactiva.';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { username?: string; password?: string };
    const identificador = (body.username ?? '').trim();
    const password = body.password ?? '';

    if (!identificador || !password) {
      throw new HttpError(400, 'Escribe tu usuario y contraseña para continuar.');
    }

    const admin = createServiceRoleClient();

    // Permitir inicio por username o por correo registrado usando filtros parametrizados
    const columnaBusqueda = identificador.includes('@') ? 'email' : 'username';
    const { data: usuario, error: findErr } = await admin
      .from('usuario')
      .select('id, username, rol, bombero_id, activo, email, auth_user_id, bombero:bombero_id(estado)')
      .ilike(columnaBusqueda, identificador)
      .maybeSingle();

    if (findErr || !usuario || !usuario.activo || !usuario.auth_user_id) {
      throw new HttpError(401, ERROR_CREDENCIALES);
    }

    const bomberoRel = Array.isArray(usuario.bombero) ? usuario.bombero[0] : usuario.bombero;
    if (bomberoRel && bomberoRel.estado === 'DE_BAJA') {
      throw new HttpError(401, ERROR_CREDENCIALES);
    }

    const authEmail = usuario.email || emailInternoParaUsuario(usuario.username);
    const supabase = await createServerSupabaseClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: authEmail,
      password,
    });

    if (signInError) {
      throw new HttpError(401, ERROR_CREDENCIALES);
    }

    return NextResponse.json({
      usuario: {
        id: usuario.id,
        username: usuario.username,
        rol: usuario.rol,
        bomberoId: usuario.bombero_id,
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
