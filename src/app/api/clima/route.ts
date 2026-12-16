import { NextResponse } from 'next/server';
import { exigirSesion } from '@/lib/supabase/auth';
import { HttpError, jsonError } from '@/lib/supabase/errors';

const OPEN_METEO_URL =
  'https://api.open-meteo.com/v1/forecast?latitude=12.1364&longitude=-86.2514&timezone=America%2FManagua&forecast_days=1&daily=precipitation_probability_max&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,wind_direction_10m';

export async function GET() {
  try {
    await exigirSesion(['ADMIN', 'DESPACHADOR']);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch(OPEN_METEO_URL, {
        headers: {
          'User-Agent': 'BCBM-Systems-Web/1.0 (Benemerito Cuerpo de Bomberos de Managua)',
          Accept: 'application/json',
        },
        signal: controller.signal,
        cache: 'no-store',
      });
      if (!res.ok) {
        throw new HttpError(502, `Servicio externo HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        current?: {
          temperature_2m?: number;
          relative_humidity_2m?: number;
          precipitation?: number;
          wind_speed_10m?: number;
          wind_direction_10m?: number;
          time?: string;
        };
        daily?: {
          precipitation_probability_max?: (number | null)[];
        };
      };

      const c = data.current;
      if (!c) throw new HttpError(502, 'Respuesta incompleta de Open-Meteo.');

      const prob = data.daily?.precipitation_probability_max?.[0];
      const hora = (c.time ?? '').replace('T', ' ');
      const probTexto = prob === null || prob === undefined ? 'sin dato' : `${prob}%`;
      const texto = `Managua · ${c.temperature_2m ?? '—'} °C · Humedad ${c.relative_humidity_2m ?? '—'}% · Viento ${c.wind_speed_10m ?? '—'} km/h (${c.wind_direction_10m ?? '—'}°) · Precipitación ${c.precipitation ?? 0} mm · Prob. lluvia máx. ${probTexto} (${hora})`;

      return NextResponse.json({
        texto,
        temperatura: c.temperature_2m ?? null,
        humedad: c.relative_humidity_2m ?? null,
        viento: c.wind_speed_10m ?? null,
        direccionViento: c.wind_direction_10m ?? null,
        precipitacion: c.precipitation ?? null,
        probabilidadLluvia: prob ?? null,
        hora,
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (error) {
    return jsonError(error);
  }
}
