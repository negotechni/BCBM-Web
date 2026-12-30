import { NextResponse } from 'next/server';
import { validarPassword, validarTexto } from '@/lib/domain/validations';
import { emailInternoParaUsuario, exigirSesion } from '@/lib/supabase/auth';
import { HttpError, jsonError } from '@/lib/supabase/errors';
import { createServiceRoleClient } from '@/lib/supabase/server';

export async function GET() {
  try {
    const { supabase } = await exigirSesion(['ADMIN']);

    const [{ data: usuarios, error: uErr }, { data: bomberos, error: bErr }] = await Promise.all([
      supabase
        .from('usuario')
        .select('id, username, rol, bombero_id, activo, email, auth_user_id, bombero:bombero_id(id, nombre, apellido, estado)')
        .order('username'),
      supabase
        .from('bombero')
        .select('id, nombre, apellido, cedula, numero_carnet, rango, compania, estado')
        .order('apellido')
        .order('nombre'),
    ]);

    if (uErr) throw uErr;
    if (bErr) throw bErr;

    return NextResponse.json({
      usuarios: usuarios ?? [],
      bomberos: bomberos ?? [],
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase } = await exigirSesion(['ADMIN']);
    const body = (await request.json()) as {
      id?: number | null;
      username?: string;
      password?: string;
      email?: string | null;
      rol?: string;
      bombero_id?: number | null;
      activo?: boolean;
    };

    const id = body.id ?? null;
    const username = validarTexto(body.username, 'Usuario', 50);
    const rol = body.rol ?? '';
    const bomberoId = body.bombero_id ?? null;
    const activo = body.activo !== false;
    const passwordRaw = body.password ?? '';
    const email = (body.email ?? '').trim() || emailInternoParaUsuario(username);

    const admin = createServiceRoleClient();

    if (id === null) {
      // Alta nueva: exigir contraseña válida, crear usuario en Supabase Auth y luego perfil vía RPC
      const password = validarPassword(passwordRaw);

      const { data: authCreated, error: authErr } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { username },
      });
      if (authErr || !authCreated.user) {
        throw new HttpError(400, authErr?.message ?? 'No se pudo crear la identidad en Supabase Auth.');
      }

      const { data: nuevoId, error: rpcErr } = await supabase.rpc('rpc_guardar_usuario_perfil', {
        p_id: null,
        p_username: username,
        p_rol: rol,
        p_bombero_id: bomberoId,
        p_activo: activo,
        p_auth_user_id: authCreated.user.id,
        p_email: email,
      });

      if (rpcErr) {
        await admin.auth.admin.deleteUser(authCreated.user.id);
        throw rpcErr;
      }

      return NextResponse.json({ id: nuevoId, mensaje: 'Cuenta creada correctamente.' });
    }

    // Edición existente: primero validar/guardar en PostgreSQL vía RPC (locks + reglas de negocio)
    if (passwordRaw) validarPassword(passwordRaw);

    const { data: existente } = await admin
      .from('usuario')
      .select('id, auth_user_id, email')
      .eq('id', id)
      .maybeSingle();

    let authUserId = existente?.auth_user_id ?? null;

    // Si es un usuario legado sin identidad en Auth todavía, provisionarla al definir contraseña
    if (!authUserId && passwordRaw) {
      const { data: authCreated, error: authErr } = await admin.auth.admin.createUser({
        email,
        password: passwordRaw,
        email_confirm: true,
        user_metadata: { username },
      });
      if (authErr || !authCreated.user) {
        throw new HttpError(400, authErr?.message ?? 'No se pudo vincular la cuenta en Supabase Auth.');
      }
      authUserId = authCreated.user.id;
    }

    const { data: updatedId, error: rpcErr } = await supabase.rpc('rpc_guardar_usuario_perfil', {
      p_id: id,
      p_username: username,
      p_rol: rol,
      p_bombero_id: bomberoId,
      p_activo: activo,
      p_auth_user_id: authUserId,
      p_email: email,
    });
    if (rpcErr) throw rpcErr;

    if (authUserId) {
      const updatePayload: { email?: string; password?: string; user_metadata?: Record<string, unknown> } = {
        user_metadata: { username },
      };
      if (email && email !== existente?.email) updatePayload.email = email;
      if (passwordRaw) updatePayload.password = passwordRaw;
      if (updatePayload.email || updatePayload.password) {
        const { error: updAuthErr } = await admin.auth.admin.updateUserById(authUserId, updatePayload);
        if (updAuthErr) throw new HttpError(400, updAuthErr.message);
      }
    }

    return NextResponse.json({ id: updatedId, mensaje: 'Cuenta actualizada correctamente.' });
  } catch (error) {
    return jsonError(error);
  }
}
