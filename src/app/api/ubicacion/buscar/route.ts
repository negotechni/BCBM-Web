import { NextResponse } from 'next/server';
import { exigirSesion } from '@/lib/supabase/auth';
import { HttpError, jsonError } from '@/lib/supabase/errors';

interface Lugar {
  nombre: string;
  latitud: number;
  longitud: number;
}

const cache = new Map<string, Lugar[]>();
let ultimoRequestMs = 0;

export async function GET(request: Request) {
  try {
    await exigirSesion(['ADMIN', 'DESPACHADOR']);

    const { searchParams } = new URL(request.url);
    const raw = (searchParams.get('q') ?? '').trim();
    if (raw.length < 3 || raw.length > 150) {
      throw new HttpError(400, 'Escribe una referencia de entre 3 y 150 caracteres.');
    }

    const clave = raw.replace(/\s+/g, ' ').toLowerCase();
    const cached = cache.get(clave);
    if (cached) {
      return NextResponse.json({ lugares: cached, cache: true });
    }

    const now = Date.now();
    if (now - ultimoRequestMs < 1100) {
      throw new HttpError(429, 'Espera un segundo para buscar.');
    }
    ultimoRequestMs = now;

    const baseUrl = process.env.BCBM_NOMINATIM_URL || 'https://nominatim.openstreetmap.org/search';
    const url = `${baseUrl}?format=jsonv2&countrycodes=ni&limit=5&accept-language=es&q=${encodeURIComponent(`${clave}, Managua, Nicaragua`)}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'BCBM-Systems-Web/1.0 (Benemerito Cuerpo de Bomberos de Managua)',
          Accept: 'application/json',
        },
        signal: controller.signal,
        cache: 'no-store',
      });
      if (!res.ok) {
        throw new HttpError(502, `Consulta de ubicación no disponible (HTTP ${res.status}).`);
      }
      const rows = (await res.json()) as { display_name?: string; lat?: string; lon?: string }[];
      const lugares: Lugar[] = rows
        .map((r) => ({
          nombre: r.display_name ?? '',
          latitud: Number(r.lat),
          longitud: Number(r.lon),
        }))
        .filter((l) => l.nombre && Number.isFinite(l.latitud) && Number.isFinite(l.longitud));

      if (cache.size >= 200) {
        const oldestKey = cache.keys().next().value;
        if (oldestKey) cache.delete(oldestKey);
      }
      cache.set(clave, lugares);

      return NextResponse.json({ lugares, cache: false });
    } finally {
      clearTimeout(timer);
    }
  } catch (error) {
    return jsonError(error);
  }
}
