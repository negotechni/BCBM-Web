import { NextResponse } from 'next/server';

export class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

interface PgLikeError {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
}

/** Traduce errores de PostgreSQL / Supabase / validación a respuestas HTTP seguras en español. */
export function traducirError(error: unknown): { status: number; message: string } {
  if (error instanceof HttpError) {
    return { status: error.status, message: error.message };
  }

  const err = error as PgLikeError | Error | null | undefined;
  const code = (err as PgLikeError)?.code;
  const msg = err?.message ?? '';

  if (code === '42501') {
    return { status: 403, message: msg || 'No tienes permisos para realizar esta operación.' };
  }
  if (code === '40001') {
    return { status: 409, message: msg || 'El registro cambió. Actualiza el listado e intenta de nuevo.' };
  }
  if (code === '23505') {
    if (msg.includes('uq_unidad_salida_abierta')) {
      return { status: 409, message: 'La unidad ya tiene una salida abierta. Actualiza la lista.' };
    }
    if (msg.includes('emergencia_numero_acta_idx')) {
      return { status: 409, message: 'Ya existe un acta registrada con ese número.' };
    }
    if (msg.includes('bombero_cedula_key')) {
      return { status: 409, message: 'Ya existe un bombero registrado con esa cédula.' };
    }
    if (msg.includes('bombero_numero_carnet_key')) {
      return { status: 409, message: 'Ya existe un bombero registrado con ese número de carnet.' };
    }
    if (msg.includes('unidad_codigo_key')) {
      return { status: 409, message: 'Ya existe una unidad con ese código.' };
    }
    if (msg.includes('uq_catalogo_nombre')) {
      return { status: 409, message: 'Ya existe esa opción en el catálogo.' };
    }
    return { status: 409, message: msg || 'Ya existe un registro con ese dato único.' };
  }
  if (code === '22023' || code === '23514' || code === '23503') {
    return { status: 400, message: msg || 'Los datos ingresados no cumplen las reglas del sistema.' };
  }

  if (error instanceof Error && msg) {
    // No filtrar detalles internos de conexión o stack traces
    if (/ECONNREFUSED|ENOTFOUND|fetch failed|JWT|apikey/i.test(msg)) {
      return { status: 503, message: 'No se pudo conectar con el servicio de base de datos. Intenta nuevamente.' };
    }
    return { status: 400, message: msg };
  }

  return { status: 500, message: 'No se pudo completar la operación. Intenta nuevamente.' };
}

export function jsonError(error: unknown) {
  const { status, message } = traducirError(error);
  return NextResponse.json({ error: message }, { status });
}
