import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { exigirSesion } from '@/lib/supabase/auth';
import { HttpError, jsonError } from '@/lib/supabase/errors';
import { createServiceRoleClient } from '@/lib/supabase/server';

const BUCKET = 'bcbm-evidencias';
const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const entidad = (searchParams.get('entidad') || '').toUpperCase();
    const entidadId = Number(searchParams.get('entidadId') || '0');

    if (entidad !== 'EMERGENCIA' && entidad !== 'MANTENIMIENTO') {
      throw new HttpError(400, 'Entidad de evidencia inválida.');
    }
    if (!Number.isInteger(entidadId) || entidadId <= 0) {
      throw new HttpError(400, 'ID de registro inválido.');
    }

    const roles = entidad === 'EMERGENCIA' ? (['ADMIN', 'DESPACHADOR'] as const) : undefined;
    const { supabase } = await exigirSesion(roles ? [...roles] : undefined);

    const { data: rows, error } = await supabase
      .from('evidencia_adjunto')
      .select(
        'id, entidad, entidad_id, nombre_archivo, storage_path, mime_type, tamano_bytes, descripcion, subido_por, subido_en, usuario:subido_por(username)',
      )
      .eq('entidad', entidad)
      .eq('entidad_id', entidadId)
      .order('subido_en', { ascending: false });

    if (error) throw error;

    const admin = createServiceRoleClient();
    const evidencias = await Promise.all(
      (rows ?? []).map(async (r) => {
        const u = Array.isArray(r.usuario) ? r.usuario[0] : r.usuario;
        const { data: signed } = await admin.storage
          .from(BUCKET)
          .createSignedUrl(r.storage_path, 300);
        return {
          id: r.id,
          entidad: r.entidad,
          entidad_id: r.entidad_id,
          nombre_archivo: r.nombre_archivo,
          mime_type: r.mime_type,
          tamano_bytes: r.tamano_bytes,
          descripcion: r.descripcion,
          subido_por: r.subido_por,
          subido_por_username: u?.username ?? `#${r.subido_por}`,
          subido_en: r.subido_en,
          signed_url: signed?.signedUrl ?? null,
        };
      }),
    );

    return NextResponse.json({ evidencias });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const entidad = String(formData.get('entidad') || '').toUpperCase();
    const entidadId = Number(formData.get('entidadId') || '0');
    const descripcion = String(formData.get('descripcion') || '').trim();
    const archivo = formData.get('archivo');

    if (entidad !== 'EMERGENCIA' && entidad !== 'MANTENIMIENTO') {
      throw new HttpError(400, 'Entidad de evidencia inválida.');
    }
    if (!Number.isInteger(entidadId) || entidadId <= 0) {
      throw new HttpError(400, 'ID de registro inválido.');
    }

    const allowedRoles = entidad === 'EMERGENCIA' ? ['ADMIN', 'DESPACHADOR'] : ['ADMIN'];
    const { supabase } = await exigirSesion(allowedRoles as ('ADMIN' | 'DESPACHADOR')[]);

    if (!(archivo instanceof File) || archivo.size <= 0) {
      throw new HttpError(400, 'Selecciona un archivo válido (imagen JPG/PNG/WebP o PDF).');
    }
    if (archivo.size > MAX_BYTES) {
      throw new HttpError(400, 'El archivo supera el límite máximo de 10 MB.');
    }
    if (!ALLOWED_MIME.has(archivo.type)) {
      throw new HttpError(400, 'Formato no permitido. Sube únicamente JPG, PNG, WebP o PDF.');
    }

    const ext = archivo.name.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'bin';
    const storagePath = `${entidad.toLowerCase()}/${entidadId}/${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
    const bytes = new Uint8Array(await archivo.arrayBuffer());

    const admin = createServiceRoleClient();
    const { error: upErr } = await admin.storage.from(BUCKET).upload(storagePath, bytes, {
      contentType: archivo.type,
      upsert: false,
    });
    if (upErr) throw new HttpError(500, `No se pudo subir el archivo: ${upErr.message}`);

    const { data: evId, error: rpcErr } = await supabase.rpc('rpc_registrar_evidencia', {
      p_entidad: entidad,
      p_entidad_id: entidadId,
      p_nombre_archivo: archivo.name.slice(0, 180),
      p_storage_path: storagePath,
      p_mime_type: archivo.type,
      p_tamano_bytes: archivo.size,
      p_descripcion: descripcion || null,
    });

    if (rpcErr) {
      await admin.storage.from(BUCKET).remove([storagePath]);
      throw rpcErr;
    }

    return NextResponse.json({
      id: evId,
      mensaje: 'Evidencia subida y vinculada correctamente.',
    });
  } catch (error) {
    return jsonError(error);
  }
}
