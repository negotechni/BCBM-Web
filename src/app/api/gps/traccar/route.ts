import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { ahoraManaguaIso } from '@/lib/domain/datetime';
import {
  normalizarCodigoUnidad,
  parseTraccarJson,
  parseTraccarParams,
  type TraccarPingParsed,
} from '@/lib/domain/traccar-parser';
import { createServiceRoleClient } from '@/lib/supabase/server';

function tokensCoinciden(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function extraerToken(request: Request, url: URL): string {
  const q = url.searchParams.get('token')?.trim();
  if (q) return q;
  const headerToken = request.headers.get('x-gps-token')?.trim();
  if (headerToken) return headerToken;
  const auth = request.headers.get('authorization')?.trim() ?? '';
  if (auth.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim();
  return '';
}

async function procesarPingTraccar(request: Request, ping: TraccarPingParsed | null) {
  const url = new URL(request.url);
  const token = extraerToken(request, url);
  if (!token) {
    return NextResponse.json({ error: 'Falta el token de autenticación GPS.' }, { status: 401 });
  }

  const admin = createServiceRoleClient();
  const { data: cfg, error: cfgErr } = await admin
    .from('gps_config')
    .select('traccar_activo, traccar_token')
    .eq('id', 1)
    .maybeSingle();

  if (cfgErr || !cfg) {
    return NextResponse.json({ error: 'Configuración GPS no disponible.' }, { status: 500 });
  }
  if (!cfg.traccar_activo) {
    return NextResponse.json({ error: 'Recepción Traccar Client desactivada en cabina.' }, { status: 403 });
  }
  if (!tokensCoinciden(token, String(cfg.traccar_token))) {
    return NextResponse.json({ error: 'Token GPS inválido.' }, { status: 401 });
  }

  if (!ping) {
    return NextResponse.json(
      { error: 'Faltan parámetros requeridos (id, lat, lon).' },
      { status: 400 },
    );
  }

  // Buscar la unidad por código exacto o normalizado (M-19, m19, M 19)
  const { data: unidades, error: uErr } = await admin.from('unidad').select('id, codigo');
  if (uErr) {
    return NextResponse.json({ error: 'No se pudo consultar la flota.' }, { status: 500 });
  }

  const targetNorm = normalizarCodigoUnidad(ping.deviceId);
  const unidad = (unidades ?? []).find((u) => normalizarCodigoUnidad(String(u.codigo)) === targetNorm);
  if (!unidad) {
    return NextResponse.json(
      { error: `No existe ninguna unidad con código "${ping.deviceId}". Usa por ejemplo M-19 o M-20.` },
      { status: 404 },
    );
  }

  const { error: upErr } = await admin.from('unidad_ubicacion').upsert(
    {
      unidad_id: unidad.id,
      activo: true,
      fuente: 'TRACCAR',
      latitud: ping.latitud,
      longitud: ping.longitud,
      velocidad_kmh: ping.velocidadKmh,
      rumbo: ping.rumbo,
      precision_m: ping.precisionM,
      bateria_pct: ping.bateriaPct,
      reportado_por: null,
      actualizado_en: ahoraManaguaIso(),
    },
    { onConflict: 'unidad_id' },
  );

  if (upErr) {
    return NextResponse.json({ error: 'Error al registrar ubicación GPS.' }, { status: 500 });
  }

  // Guardar punto en el historial de recorrido (con deduplicación inteligente >=15m o >=60s)
  await admin.rpc('bcbm_guardar_punto_historial_gps', {
    p_unidad_id: unidad.id,
    p_fuente: 'TRACCAR',
    p_latitud: ping.latitud,
    p_longitud: ping.longitud,
    p_velocidad_kmh: ping.velocidadKmh,
    p_rumbo: ping.rumbo,
    p_precision_m: ping.precisionM,
    p_bateria_pct: ping.bateriaPct,
  });

  return NextResponse.json({
    ok: true,
    unidad: unidad.codigo,
    fuente: 'TRACCAR',
  });
}

/**
 * Protocolo OsmAnd clásico por GET (usado por Traccar Client en Android e iOS).
 * Ejemplo: /api/gps/traccar?token=XXX&id=M-19&lat=12.1508&lon=-86.284&speed=12&batt=90
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const ping = parseTraccarParams(url.searchParams);
  return procesarPingTraccar(request, ping);
}

/**
 * Soporta tanto POST con query params / form-urlencoded (OsmAnd)
 * como POST JSON moderno de Traccar Client v9+.
 */
export async function POST(request: Request) {
  const url = new URL(request.url);
  let ping = parseTraccarParams(url.searchParams);

  if (!ping) {
    const contentType = request.headers.get('content-type') || '';
    const fallbackId = url.searchParams.get('id') || url.searchParams.get('device_id') || '';
    try {
      if (contentType.includes('application/json')) {
        const json = await request.json();
        ping = parseTraccarJson(json, fallbackId);
      } else if (contentType.includes('application/x-www-form-urlencoded')) {
        const txt = await request.text();
        ping = parseTraccarParams(new URLSearchParams(txt));
      } else {
        const txt = await request.text();
        if (txt.trim().startsWith('{')) {
          ping = parseTraccarJson(JSON.parse(txt), fallbackId);
        } else if (txt.includes('=')) {
          ping = parseTraccarParams(new URLSearchParams(txt));
        }
      }
    } catch {
      ping = null;
    }
  }

  return procesarPingTraccar(request, ping);
}
