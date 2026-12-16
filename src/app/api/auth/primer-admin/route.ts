import { NextResponse } from 'next/server';
import { validarPassword } from '@/lib/domain/validations';
import { emailInternoParaUsuario } from '@/lib/supabase/auth';
import { HttpError, jsonError } from '@/lib/supabase/errors';
import { createServiceRoleClient } from '@/lib/supabase/server';

export async function GET() {
  try {
    const admin = createServiceRoleClient();
    const { data, error } = await admin.rpc('rpc_requiere_primer_admin');
    if (error) throw error;
    return NextResponse.json({ requierePrimerAdmin: Boolean(data) });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { password?: string; repetir?: string };
    const password = validarPassword(body.password);
    if (body.repetir !== undefined && password !== body.repetir) {
      throw new HttpError(400, 'Las contraseñas no coinciden.');
    }

    const admin = createServiceRoleClient();

    // Verificar que realmente no existan usuarios
    const { count, error: countErr } = await admin
      .from('usuario')
      .select('id', { count: 'exact', head: true });
    if (countErr) throw countErr;
    if ((count ?? 0) > 0) {
      throw new HttpError(409, 'Ya existe al menos un usuario en el sistema. Inicia sesión normalmente.');
    }

    const username = 'admin';
    const email = emailInternoParaUsuario(username);

    const { data: created, error: authErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { username },
    });
    if (authErr || !created.user) {
      throw new HttpError(400, authErr?.message ?? 'No se pudo crear la cuenta de autenticación.');
    }

    const { error: insertErr } = await admin.from('usuario').insert({
      username,
      rol: 'ADMIN',
      bombero_id: null,
      activo: true,
      auth_user_id: created.user.id,
      email,
    });

    if (insertErr) {
      // Revertir usuario de Auth si falló la inserción en tabla usuario
      await admin.auth.admin.deleteUser(created.user.id);
      throw insertErr;
    }

    return NextResponse.json({
      ok: true,
      username,
      mensaje: 'Administrador creado. Ingresa con admin y la contraseña que elegiste.',
    });
  } catch (error) {
    return jsonError(error);
  }
}
