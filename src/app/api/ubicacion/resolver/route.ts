import { NextResponse } from 'next/server';
import {
  esHostMapaPermitido,
  extraerUrlDeTexto,
  parsearCoordenadasTexto,
  type CoordenadaResuelta,
} from '@/lib/domain/ubicacion-parser';
import { exigirSesion } from '@/lib/supabase/auth';
import { HttpError, jsonError } from '@/lib/supabase/errors';

async function geocodificacionInversa(lat: number, lon: number): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3200);
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&accept-language=es&zoom=17`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'BCBM-Systems-Web/1.0 (Benemerito Cuerpo de Bomberos de Managua)',
        Accept: 'application/json',
      },
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      display_name?: string;
      address?: {
        road?: string;
        neighbourhood?: string;
        suburb?: string;
        city_district?: string;
        city?: string;
      };
    };
    const a = data.address;
    if (a) {
      const partes = [a.road, a.neighbourhood || a.suburb, a.city_district, a.city].filter(Boolean);
      if (partes.length > 0) return partes.join(', ').slice(0, 200);
    }
    return data.display_name ? data.display_name.slice(0, 200) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(request: Request) {
  try {
    await exigirSesion(['ADMIN', 'DESPACHADOR']);
    const body = (await request.json()) as { texto?: string };
    const texto = (body.texto ?? '').trim();

    if (!texto || texto.length > 1500) {
      throw new HttpError(
        400,
        'Pega un enlace de ubicación de WhatsApp, Google Maps, Waze o coordenadas (ej. 12.1363, -86.2513).',
      );
    }

    let resuelta: CoordenadaResuelta | null = parsearCoordenadasTexto(texto);
    let urlFinal: string | null = null;

    // Si es un enlace acortado de Google Maps / Waze (ej. maps.app.goo.gl/...), resolver redirección en servidor
    if (!resuelta) {
      const url = extraerUrlDeTexto(texto);
      if (!url) {
        throw new HttpError(
          400,
          'No se detectaron coordenadas ni un enlace de ubicación válido. Copia el enlace desde WhatsApp, Google Maps o Waze.',
        );
      }
      if (!esHostMapaPermitido(url)) {
        throw new HttpError(
          400,
          'Solo se admiten enlaces de WhatsApp/Google Maps (maps.google.com, maps.app.goo.gl, goo.gl), Waze o Apple Maps.',
        );
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const res = await fetch(url, {
          method: 'GET',
          redirect: 'follow',
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; BCBM-Systems-Web/1.0)',
            Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
          },
          signal: controller.signal,
          cache: 'no-store',
        });

        urlFinal = res.url || url;
        if (!esHostMapaPermitido(urlFinal)) {
          throw new HttpError(400, 'El enlace redirigió a un dominio no reconocido de mapas.');
        }

        resuelta = parsearCoordenadasTexto(urlFinal);

        // Si el enlace final no trajo coordenadas en la URL, inspeccionar los primeros 60 KB de HTML/meta tags
        if (!resuelta) {
          const html = (await res.text()).slice(0, 60000);
          resuelta = parsearCoordenadasTexto(html);
        }
      } catch (err) {
        if (err instanceof HttpError) throw err;
        throw new HttpError(
          502,
          'No se pudo abrir el enlace corto de mapa. Si es posible, copia las coordenadas directamente desde Google Maps.',
        );
      } finally {
        clearTimeout(timer);
      }
    }

    if (!resuelta) {
      throw new HttpError(
        400,
        'No se encontraron coordenadas GPS dentro de ese enlace. En Google Maps o WhatsApp mantén presionado el pin y copia el enlace o las coordenadas.',
      );
    }

    const direccionSugerida = await geocodificacionInversa(resuelta.latitud, resuelta.longitud);

    return NextResponse.json({
      latitud: resuelta.latitud,
      longitud: resuelta.longitud,
      fuente: resuelta.fuente,
      enNicaragua: resuelta.enNicaragua,
      direccionSugerida,
      urlResuelta: urlFinal,
    });
  } catch (error) {
    return jsonError(error);
  }
}
